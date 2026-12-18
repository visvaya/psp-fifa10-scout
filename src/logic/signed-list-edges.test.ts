import { describe, expect, it } from "vitest";
import { initialScoutState, scoutReducer } from "./scout-state.ts";
import type { ScoutState } from "./scout-state.ts";
import {
  needsSignedList,
  profileModeOf,
  signingPreferenceOf,
  signingReducer,
  withSignedList,
  withTransferWageShown,
} from "./signed-list.ts";
import { TEST_CAREER, testPlayer } from "./test-support/player-fixtures.ts";

const SIGNING = { afterSigning: true, atPeak: false } as const;
const money = { price: 15_000_000, wage: 8700, priceEuro: 15_449_999.6, wageEuro: 8742.2 };
const BEFORE = testPlayer({ id: 1, potential: 80, ...money });
const VALUES = [1_000_000, 2_000_000, 3_000_000, 4_000_000, 5_000_000];
const READY: ScoutState = {
  ...initialScoutState,
  afterSigning: true,
  transferYears: 2,
  career: TEST_CAREER,
  players: [BEFORE],
};
const LOADING = { requestId: 1, phase: "game", restored: false } as const;

/** The state after signing is asked for, with the worker's reply for `built`. */
const withBuilt = (state: ScoutState, ...built: Parameters<typeof testPlayer>[0][]) =>
  signingReducer(
    { ...state, signed: "pending", signedMode: SIGNING },
    { type: "signed-built", mode: SIGNING, players: built.map((player) => testPlayer(player)) },
  );
const shown = ({ signed }: ScoutState) => (typeof signed === "object" ? signed : []);

describe("the stored profile settings", () => {
  it("keep only what is switched on or chosen", () => {
    expect(signingPreferenceOf({})).toStrictEqual({});
    expect(
      signingPreferenceOf({ afterSigning: true, transferYears: 3, atPeak: true }),
    ).toStrictEqual({ afterSigning: true, transferYears: 3, atPeak: true });
  });
});

describe("when the list after signing is wanted", () => {
  it("needs a career, its players and no load, and is asked for once", () => {
    expect(needsSignedList(READY)).toBe(true);
    expect(needsSignedList({ ...READY, career: null })).toBe(false);
    expect(needsSignedList({ ...READY, players: null })).toBe(false);
    expect(needsSignedList({ ...READY, loading: LOADING })).toBe(false);
    expect(needsSignedList({ ...READY, signed: [] })).toBe(false);
  });
});

describe("keeping the list after signing in step", () => {
  const BUILT = { ...READY, signed: [BEFORE], signedMode: SIGNING };
  const action = { type: "anything" };

  it("drops a list that has no profile it was built for", () => {
    const { signedMode: _mode, ...unknown } = BUILT;
    expect(withSignedList(unknown, unknown, action)).not.toHaveProperty("signed");
  });

  it("drops the list after a load that brought other players, and no earlier", () => {
    const loaded = { ...BUILT, players: [testPlayer({ id: 2 })] };
    expect(withSignedList({ ...BUILT, loading: LOADING }, loaded, action)).not.toHaveProperty(
      "signed",
    );
    expect(withSignedList(BUILT, loaded, action)).toBe(loaded);
    const stillLoading = { ...loaded, loading: LOADING };
    expect(withSignedList({ ...BUILT, loading: LOADING }, stillLoading, action)).toBe(stillLoading);
    expect(withSignedList({ ...BUILT, loading: LOADING }, BUILT, action)).toBe(BUILT);
  });

  it("tells the profiles apart by each part", () => {
    const peak = { ...BUILT, signedMode: { afterSigning: true, atPeak: true } };
    expect(withSignedList(peak, peak, action)).not.toHaveProperty("signed");
    const other = { ...BUILT, signedMode: { afterSigning: false, atPeak: false } };
    expect(withSignedList(other, other, action)).not.toHaveProperty("signed");
    expect(profileModeOf(BUILT)).toEqual(SIGNING);
  });
});

describe("a reply for the list after signing", () => {
  it("is ignored when no list is asked for", () => {
    const state = { ...READY, signed: [BEFORE], signedMode: SIGNING };
    expect(
      signingReducer(state, { type: "signed-built", mode: SIGNING, players: [testPlayer()] }),
    ).toBe(state);
  });

  it("gives a player the money before signing unless both his values at the club are known", () => {
    const signed = { id: 1, signedValuesEuro: VALUES, signedWageEuro: 10_000 };
    expect(shown(withBuilt(READY, signed))[0]).toMatchObject({ price: 2_000_000, wage: 10_000 });
    for (const lacking of [{ signedWageEuro: null }, { signedValuesEuro: null }]) {
      expect(shown(withBuilt(READY, { ...signed, ...lacking }))[0]).toMatchObject({
        price: 15_000_000,
        wage: 8700,
      });
    }
  });

  it("gives every player outside the career the money before signing, and no wage to ask", () => {
    const signed = { id: 1, signedValuesEuro: VALUES, signedWageEuro: 10_000 };
    const careerless = { ...READY, career: null };
    const [player] = shown(withBuilt(careerless, signed));
    expect(player).toMatchObject({ price: 15_000_000, wage: 8700, transferWage: null });
  });

  it("asks no wage of a player the list before signing does not know or without both values", () => {
    const signed = { signedValuesEuro: VALUES, signedWageEuro: 10_000 };
    const players = shown(
      withBuilt(
        READY,
        { id: 9, ...signed },
        { id: 1, ...signed, signedWageEuro: null },
        { id: 1, ...signed, signedValuesEuro: null },
        { id: 1, ...signed },
      ),
    );
    expect(players.map((player) => player.transferWage === null)).toEqual([
      true,
      true,
      true,
      false,
    ]);
  });

  it("shows the wage at the user's club in the chosen currency, not as a stored one", () => {
    const pounds = { ...READY, currency: 1 } as const;
    const [player] = shown(
      withBuilt(pounds, { id: 1, signedValuesEuro: VALUES, signedWageEuro: 10_000 }),
    );
    expect(player?.wage).toBeLessThan(10_000);
    expect(player?.wage).toBeGreaterThan(0);
  });
});

describe("withTransferWageShown", () => {
  const range = { min: 1 };
  const filters = { text: "a", ranges: { transferWage: range, age: range } };

  it("leaves a state with nothing to hide as it is", () => {
    const state = { ...initialScoutState, filters: { text: "a" } };
    expect(withTransferWageShown(state)).toBe(state);
    expect(withTransferWageShown({ ...state, afterSigning: true as const, filters })).toMatchObject(
      { filters },
    );
  });

  it("drops the range alone without the profile, the other filters staying", () => {
    const state = { ...initialScoutState, filters };
    expect(withTransferWageShown(state).filters).toEqual({ text: "a", ranges: { age: range } });
    expect(scoutReducer(state, { type: "after-signing-shown", shown: false }).filters).toEqual({
      text: "a",
      ranges: { age: range },
    });
  });
});
