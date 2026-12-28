import { describe, expect, it } from "vitest";
import { DEFAULT_SORT, initialScoutState, scoutReducer } from "./scout-state.ts";
import type { Preferences, ScoutState } from "./scout-state.ts";
import { offerTerms } from "./offer.ts";
import { canResetSettings } from "./settings-reset.ts";
import { OUTSIDE_ELEVEN } from "./roles.ts";
import { needsSignedList, profileModeOf, shownPlayers } from "./signed-list.ts";
import { TEST_CAREER, testPlayer } from "./test-support/player-fixtures.ts";

/** The profile after a transfer alone. */
const SIGNING = { afterSigning: true, atPeak: false } as const;

const money = { price: 15_000_000, wage: 8700, priceEuro: 15_449_999.6, wageEuro: 8742.2 };
const BEFORE = testPlayer({ id: 1, potential: 80, ...money });
const AFTER = testPlayer({ id: 1, potential: 84, ...money });

const loaded = (from: ScoutState, requestId = 1): ScoutState =>
  scoutReducer(scoutReducer(from, { type: "load-started", requestId }), {
    type: "load-succeeded",
    requestId,
    players: [BEFORE],
    myTeamId: 5,
    career: TEST_CAREER,
    curves: new Map(),
    languages: {},
    attachedLanguage: null,
  });

const moneyShown = (state: ScoutState) =>
  shownPlayers(state)?.map(({ price, wage }) => ({ price, wage }));

/** The least wage the offer form asks for BEFORE at a contract of `years`. */
const needed = (years: number) =>
  offerTerms(BEFORE, TEST_CAREER.offer, { double: false, bonusPercent: 0, years })?.wage;

/** The state with these preferences restored over the defaults. */
const restore = (preferences: Partial<Preferences>): ScoutState =>
  scoutReducer(initialScoutState, {
    type: "preferences-restored",
    preferences: {
      filters: {},
      sort: initialScoutState.sort,
      showPotential: false,
      ...preferences,
    },
  });

const switched = (state: ScoutState, shown = true): ScoutState =>
  scoutReducer(state, { type: "after-signing-shown", shown });

const built = (state: ScoutState, players: readonly (typeof AFTER)[] | null = [AFTER]) =>
  scoutReducer(scoutReducer(state, { type: "signed-requested", mode: profileModeOf(state) }), {
    type: "signed-built",
    players,
    mode: profileModeOf(state),
  });

describe("the list after signing", () => {
  it("is asked for once the setting is on with a career loaded, and not again", () => {
    const career = loaded(initialScoutState);
    expect(needsSignedList(career)).toBe(false);
    const on = switched(career);
    expect(on.afterSigning).toBe(true);
    expect(needsSignedList(on)).toBe(true);
    expect(needsSignedList(scoutReducer(on, { type: "signed-requested", mode: SIGNING }))).toBe(
      false,
    );
    // Without a career there is nothing to sign.
    expect(needsSignedList(switched(initialScoutState))).toBe(false);
  });

  it("shows the built list while the setting is on, and the players before signing otherwise", () => {
    const on = switched(loaded(initialScoutState));
    expect(shownPlayers(scoutReducer(on, { type: "signed-requested", mode: SIGNING }))).toEqual([
      BEFORE,
    ]);
    const ready = built(on);
    expect(shownPlayers(ready)?.map((player) => player.potential)).toEqual([84]);
    expect(shownPlayers(switched(ready, false))).toEqual([BEFORE]);
  });

  it("marks a list the worker could not build as failed, showing the players before signing", () => {
    const failed = built(switched(loaded(initialScoutState)), null);
    expect(failed.signed).toBe("failed");
    expect(shownPlayers(failed)).toEqual([BEFORE]);
  });

  it("fails a list still pending when the worker is gone, and keeps a built one through a failed load", () => {
    const failure = {
      type: "load-failed",
      requestId: 1,
      error: { stage: "game", kind: "unexpected" },
    } as const;
    const pending = scoutReducer(switched(loaded(initialScoutState)), {
      type: "signed-requested",
      mode: SIGNING,
    });
    expect(scoutReducer(pending, failure).signed).toBe("failed");
    const ready = built(switched(loaded(initialScoutState)));
    expect(scoutReducer(ready, failure).signed).toBe(ready.signed);
  });

  it("keeps the money before signing for a player without values at the user's club", () => {
    const richer = testPlayer({ id: 1, potential: 84, price: 20_000_000, priceEuro: 20_000_000 });
    const ready = built(switched(loaded(initialScoutState)), [richer]);
    expect(
      shownPlayers(ready)?.map(({ potential, price, wage }) => ({ potential, price, wage })),
    ).toEqual([{ potential: 84, price: 15_000_000, wage: 8700 }]);
  });

  // Owner, 2026-11-14 (roadmap 56(c)): after a transfer his price is his value at the user's club for
  // the contract he wants, or for the length chosen beside the switch, and his wage the market wage there.
  const SIGNED = testPlayer({
    id: 1,
    potential: 84,
    ...money,
    signedValuesEuro: [1_000_000, 2_000_000, 3_000_000, 4_000_000, 5_000_000],
    signedWageEuro: 10_000,
  });

  it("prices a player at the user's club for the contract he wants", () => {
    // Born 1984, retiring at 35, the season ending in 2010; id 1 wants (1 mod 5) + 1 = 2 years.
    const ready = built(switched(loaded(initialScoutState)), [SIGNED]);
    expect(moneyShown(ready)).toEqual([{ price: 2_000_000, wage: 10_000 }]);
  });

  // Owner, 2026-11-14 (decision 1b): the wage he will be paid, the least his offer needs, beside the market wage.
  it("gives the wage his offer needs at the user's club for the length he wants or the one chosen", () => {
    const ready = built(switched(loaded(initialScoutState)), [SIGNED]);
    expect(shownPlayers(ready)?.[0]?.transferWage).toBe(needed(2));
    const four = scoutReducer(ready, { type: "transfer-years-chosen", years: 4 });
    expect(shownPlayers(four)?.[0]?.transferWage).toBe(needed(4));
    expect(needed(4)).not.toBe(needed(2));
  });

  it("sorts by the wage after a transfer only while its profile is on", () => {
    const sort = { key: "transferWage", direction: "descending" } as const;
    const on = scoutReducer(switched(loaded(initialScoutState)), {
      type: "sort-changed",
      key: "transferWage",
    });
    expect(on.sort.key).toBe("transferWage");
    const off = switched(on, false);
    expect(off.sort).toEqual(DEFAULT_SORT);
    const moved = switched(scoutReducer(on, { type: "sort-changed", key: "age" }), false);
    expect(scoutReducer(moved, { type: "undo" }).sort).toEqual(DEFAULT_SORT);
    const filterSets = [{ name: "A", filters: {}, sort }];
    const load = { type: "filter-set-loaded", name: "A" } as const;
    expect(scoutReducer({ ...off, filterSets }, load).sort).toEqual(DEFAULT_SORT);
    expect(scoutReducer({ ...on, filterSets }, load).sort).toEqual(sort);
    expect(restore({ sort }).sort).toEqual(DEFAULT_SORT);
    expect(restore({ sort, afterSigning: true }).sort).toEqual(sort);
  });

  // CodeRabbit on #204: a hidden range would leave every player out, with no control to clear it.
  it("drops the range of the wage after a transfer when the profile turns off", () => {
    const on = switched(loaded(initialScoutState));
    const filtered = scoutReducer(
      scoutReducer(on, {
        type: "filters-changed",
        filters: { ranges: { transferWage: { min: 1 } } },
      }),
      { type: "sort-changed", key: "transferWage" },
    );
    expect(filtered.filters.ranges?.transferWage).toEqual({ min: 1 });
    const off = switched(filtered, false);
    expect(off.filters.ranges?.transferWage).toBeUndefined();
  });

  // CodeRabbit on #204: undo could bring the range back while the profile is off.
  it("undoes to no range of the wage after a transfer while the profile is off", () => {
    const on = switched(loaded(initialScoutState));
    const ranged = scoutReducer(on, {
      type: "filters-changed",
      filters: { ranges: { transferWage: { min: 1 } } },
    });
    const sorted = scoutReducer(ranged, { type: "sort-changed", key: "age" });
    const undone = scoutReducer(switched(sorted, false), { type: "undo" });
    expect(undone.filters.ranges?.transferWage).toBeUndefined();
  });

  it("gives no wage after a transfer to a player without values at the user's club", () => {
    const ready = built(switched(loaded(initialScoutState)), [AFTER]);
    expect(shownPlayers(ready)?.[0]?.transferWage).toBeNull();
    expect(shownPlayers(loaded(initialScoutState))?.[0]?.transferWage).toBeNull();
  });

  it("prices him for the contract length chosen, and for the one he wants again", () => {
    const ready = built(switched(loaded(initialScoutState)), [SIGNED]);
    const four = scoutReducer(ready, { type: "transfer-years-chosen", years: 4 });
    expect(four.transferYears).toBe(4);
    expect(moneyShown(four)).toEqual([{ price: 4_000_000, wage: 10_000 }]);
    const wanted = scoutReducer(four, { type: "transfer-years-chosen", years: null });
    expect(wanted.transferYears).toBeUndefined();
    expect(moneyShown(wanted)).toEqual([{ price: 2_000_000, wage: 10_000 }]);
  });

  it("keeps the length chosen before the list is built, and prices the list with it", () => {
    const chosen = scoutReducer(switched(loaded(initialScoutState)), {
      type: "transfer-years-chosen",
      years: 5,
    });
    expect(chosen.signed).toBeUndefined();
    expect(moneyShown(built(chosen, [SIGNED]))).toEqual([{ price: 5_000_000, wage: 10_000 }]);
  });

  it("keeps a built player the list before signing does not know as built", () => {
    const stranger = { ...SIGNED, id: 2 };
    const ready = built(switched(loaded(initialScoutState)), [stranger]);
    expect(moneyShown(ready)).toEqual([{ price: 15_000_000, wage: 8700 }]);
  });

  it("has no price for a player any contract would outlast", () => {
    const old = { ...SIGNED, birthYear: 1975 };
    const state = loaded(initialScoutState);
    const ready = built(switched({ ...state, players: [{ ...BEFORE, birthYear: 1975 }] }), [old]);
    expect(moneyShown(ready)).toEqual([{ price: null, wage: 10_000 }]);
  });

  it("prices the built list in the shown currency, and again when it changes", () => {
    const pounds = scoutReducer(switched(loaded(initialScoutState)), {
      type: "currency-chosen",
      currency: 1,
    });
    const ready = built(pounds);
    expect(shownPlayers(ready)?.map((player) => player.price)).toEqual([13_000_000]);
    const dollars = scoutReducer(ready, { type: "currency-chosen", currency: 2 });
    expect(shownPlayers(dollars)?.map((player) => player.price)).toEqual([22_000_000]);
  });

  it("drops the list when another game or save loads, so it is asked for again", () => {
    const again = loaded(built(switched(loaded(initialScoutState))), 2);
    expect(again.signed).toBeUndefined();
    expect(needsSignedList(again)).toBe(true);
    // A late reply nothing waits for changes nothing.
    expect(scoutReducer(again, { type: "signed-built", players: [AFTER], mode: SIGNING })).toBe(
      again,
    );
  });

  it("is turned off by Resetuj, which then has something to reset", () => {
    const on = switched(loaded(initialScoutState));
    expect(canResetSettings(on)).toBe(true);
    expect(scoutReducer(on, { type: "settings-reset" }).afterSigning).toBeUndefined();
    const chosen = scoutReducer(on, { type: "transfer-years-chosen", years: 3 });
    expect(
      canResetSettings(scoutReducer(chosen, { type: "after-signing-shown", shown: false })),
    ).toBe(true);
    expect(scoutReducer(chosen, { type: "settings-reset" }).transferYears).toBeUndefined();
  });

  it("is restored from the stored preferences", () => {
    const restored = restore({ afterSigning: true, transferYears: 3 });
    expect(restored.afterSigning).toBe(true);
    expect(restored.transferYears).toBe(3);
  });

  it("restores no range of the wage after a transfer without its profile", () => {
    const restored = restore({ filters: { ranges: { transferWage: { min: 1 } } } });
    expect(restored.filters.ranges?.transferWage).toBeUndefined();
  });
});

const potential = (state: ScoutState, shown = true) =>
  scoutReducer(state, { type: "potential-shown", shown });
const peak = (state: ScoutState, shown = true) =>
  scoutReducer(state, { type: "peak-shown", shown });

// Owner, 2026-11-14 (roadmap 123): the profile at the peak, alone or with the one after a transfer.
describe("the profile at the peak", () => {
  it("is asked for only while the potential shows", () => {
    const hidden = peak(loaded(initialScoutState));
    expect(hidden.atPeak).toBe(true);
    expect(needsSignedList(hidden)).toBe(false);
    expect(needsSignedList(potential(hidden))).toBe(true);
  });

  it("drops a list built for another profile, so the new one is asked for", () => {
    const signing = built(potential(switched(loaded(initialScoutState))));
    expect(Array.isArray(signing.signed)).toBe(true);
    const both = peak(signing);
    expect(both.signed).toBeUndefined();
    expect(needsSignedList(both)).toBe(true);
    expect(profileModeOf(both)).toEqual({ afterSigning: true, atPeak: true });
  });

  it("ignores a reply built for a profile no longer asked for", () => {
    const state = potential(switched(loaded(initialScoutState)));
    const asked = scoutReducer(state, { type: "signed-requested", mode: SIGNING });
    const moved = peak(asked);
    const again = scoutReducer(moved, { type: "signed-requested", mode: profileModeOf(moved) });
    const late = scoutReducer(again, { type: "signed-built", players: [AFTER], mode: SIGNING });
    expect(late.signed).toBe("pending");
  });

  it("keeps the money the worker priced at the peak when no transfer is shown", () => {
    const atPeak = testPlayer({ id: 1, potential: 84, price: 20_000_000, priceEuro: 20_000_000 });
    const ready = built(peak(potential(loaded(initialScoutState))), [atPeak]);
    expect(shownPlayers(ready)?.map((player) => player.price)).toEqual([20_000_000]);
  });

  it("keeps the price at the peak in both profiles for a player without values at the user's club", () => {
    const atPeak = testPlayer({ id: 1, potential: 84, price: 20_000_000, priceEuro: 20_000_000 });
    const both = peak(potential(switched(loaded(initialScoutState))));
    expect(shownPlayers(built(both, [atPeak]))?.map((player) => player.price)).toEqual([
      20_000_000,
    ]);
    // The potential hidden, the peak does not show: today's money again.
    expect(moneyShown(built(potential(both, false), [atPeak]))).toEqual([
      { price: 15_000_000, wage: 8700 },
    ]);
  });

  it("prices him in both profiles for the contract he wants in the season of his peak", () => {
    // Born 1984, retiring at 35: eight seasons on, in 2018, one year is left of the two he wants today.
    const atPeak = testPlayer({
      id: 1,
      age: BEFORE.age + 8,
      signedValuesEuro: [1_000_000, 2_000_000, 3_000_000, 4_000_000, 5_000_000],
      signedWageEuro: 10_000,
    });
    const both = peak(potential(switched(loaded(initialScoutState))));
    expect(moneyShown(built(both, [atPeak]))).toEqual([{ price: 1_000_000, wage: 10_000 }]);
  });

  it("keeps the role, the state, the best eleven, the stars, the level-up and the retirement of today", () => {
    const today = {
      role: 3 * 1024,
      roleName: "3. GK",
      squadState: "toLoan",
      bestEleven: 0,
      bestElevenName: "GK",
      clubStars: 2,
      levelUpPoints: 4,
      retiring: false,
    } as const;
    const inProfile = testPlayer({
      ...AFTER,
      role: 1024,
      roleName: "1. GK",
      squadState: "toSell",
      bestEleven: OUTSIDE_ELEVEN,
      bestElevenName: null,
      clubStars: 4,
      levelUpPoints: 0,
      retiring: true,
    });
    const career = { ...loaded(initialScoutState), players: [{ ...BEFORE, ...today }] };
    for (const state of [switched(career), peak(potential(career))]) {
      expect(shownPlayers(built(state, [inProfile]))).toMatchObject([{ potential: 84, ...today }]);
    }
  });
});

describe("undo with the profiles", () => {
  it("drops the list built for both profiles when undo hides the potential", () => {
    const waiting = peak(switched(loaded(initialScoutState)));
    const shown = potential(waiting);
    const builtBoth = built(shown);
    expect(builtBoth.showPotential).toBe(true);
    expect(builtBoth.signed).toMatchObject([{ potential: 84 }]);
    const undone = scoutReducer(builtBoth, { type: "undo" });
    expect(undone.showPotential).toBe(false);
    expect(undone.signed).toBeUndefined();
    expect(needsSignedList(undone)).toBe(true);
    expect(shownPlayers(undone)?.map((player) => player.potential)).toEqual([BEFORE.potential]);
  });

  it("drops the list built for the transfer alone when undo shows the potential", () => {
    const both = peak(potential(switched(loaded(initialScoutState))));
    const hidden = potential(both, false);
    const builtAlone = built(hidden);
    expect(builtAlone.showPotential).toBe(false);
    expect(builtAlone.signed).toMatchObject([{ potential: 84 }]);
    const undone = scoutReducer(builtAlone, { type: "undo" });
    expect(undone.showPotential).toBe(true);
    expect(undone.signed).toBeUndefined();
    expect(needsSignedList(undone)).toBe(true);
    expect(shownPlayers(undone)?.map((player) => player.potential)).toEqual([BEFORE.potential]);
  });
});
