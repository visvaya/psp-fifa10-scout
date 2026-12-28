import { describe, expect, it } from "vitest";
import { initialScoutState, isRestoring, scoutReducer } from "./scout-state.ts";
import type { ScoutAction, ScoutState } from "./scout-state.ts";
import { TEST_CAREER, testPlayer } from "./test-support/player-fixtures.ts";

const started = (
  extra: Omit<Extract<ScoutAction, { type: "load-started" }>, "type" | "requestId"> = {},
  state: ScoutState = initialScoutState,
  requestId = 1,
): ScoutState => scoutReducer(state, { type: "load-started", requestId, ...extra });

const succeeded = (
  state: ScoutState,
  requestId = 1,
  career: Pick<ScoutState, "myTeamId" | "career"> = { myTeamId: null, career: null },
): ScoutState =>
  scoutReducer(state, {
    type: "load-succeeded",
    requestId,
    players: [testPlayer({ id: 1 })],
    ...career,
    curves: new Map(),
    languages: {},
    attachedLanguage: null,
  });

const BY_PRICE = {
  filters: { ranges: { price: { min: 1 } } },
  sort: { key: "price", direction: "descending" },
  showPotential: false,
} as const;

describe("restoring preferences", () => {
  it("keeps the career filters and sort after a game with a career", () => {
    const career = succeeded(started(), 1, { myTeamId: 5, career: TEST_CAREER });
    const restored = scoutReducer(career, { type: "preferences-restored", preferences: BY_PRICE });
    expect(restored).toMatchObject(BY_PRICE);
  });

  it("keeps the language, the currency and the sets the stored preferences do not name", () => {
    const filterSets = [{ name: "A", filters: {}, sort: BY_PRICE.sort }];
    const state = {
      ...initialScoutState,
      gameLanguage: "pol_pl",
      currency: 1,
      filterSets,
    } as const;
    expect(
      scoutReducer(state, { type: "preferences-restored", preferences: BY_PRICE }),
    ).toMatchObject({ gameLanguage: "pol_pl", currency: 1, filterSets });
  });

  it("keeps a sort by the position rating while its position is chosen", () => {
    const preferences = {
      filters: { positionRating: { code: 3 } },
      sort: { key: "positionRating", direction: "ascending" },
      showPotential: false,
    } as const;
    expect(
      scoutReducer(initialScoutState, { type: "preferences-restored", preferences }).sort,
    ).toEqual(preferences.sort);
  });

  it("saves a set before any game loads without dropping the career filters", () => {
    const restored = scoutReducer(initialScoutState, {
      type: "preferences-restored",
      preferences: BY_PRICE,
    });
    expect(scoutReducer(restored, { type: "filter-set-saved", name: "A" })).toMatchObject(BY_PRICE);
  });
});

describe("loading a picked or a stored game", () => {
  it("drops the list options that need the game shortlist when the game comes without a career", () => {
    const filters = { onList: "game", flags: { leadership: true } } as const;
    expect(succeeded({ ...started(), filters }).filters).toEqual({ flags: { leadership: true } });
    const both = { ...started(), filters: { onList: "both" } } as const;
    expect(succeeded(both).filters).toEqual({});
    // The own list needs no career: "na żadnej" then means off the own list.
    const own = { ...started(), filters: { onList: "tool" } } as const;
    expect(succeeded(own).filters).toEqual({ onList: "tool" });
    const none = { ...started(), filters: { onList: "none" } } as const;
    expect(succeeded(none).filters).toEqual({ onList: "none" });
  });

  it("drops the career filters and sort of preferences restored after a game without a career", () => {
    const restored = scoutReducer(succeeded(started()), {
      type: "preferences-restored",
      preferences: {
        filters: { ranges: { price: { min: 1 }, age: { max: 30 } } },
        sort: { key: "price", direction: "descending" },
        showPotential: false,
      },
    });
    expect(restored.filters).toEqual({ ranges: { age: { max: 30 } } });
    expect(restored.sort.key).not.toBe("price");
  });

  it("drops a sort by a career's yes / no field after a game without a career", () => {
    const restored = scoutReducer(succeeded(started()), {
      type: "preferences-restored",
      preferences: {
        filters: {},
        sort: { key: "transferListed", direction: "descending" },
        showPotential: false,
      },
    });
    expect(restored.sort.key).not.toBe("transferListed");
  });

  it("stays on the start view after a picked file and opens the list after the stored game", () => {
    expect(succeeded(started()).view).toBe("start");
    expect(succeeded(started({ restored: true })).view).toBe("list");
  });

  it("keeps the game file name of the last good load; a reload with the same game keeps it", () => {
    const picked = succeeded(started({ gameName: "fifa.iso" }));
    expect(picked.gameName).toBe("fifa.iso");
    expect(succeeded(started({}, picked, 2), 2).gameName).toBe("fifa.iso");
    expect(succeeded(started({ restored: true, gameName: null })).gameName).toBeNull();
  });

  it("is restoring only while the stored game loads and no players exist yet", () => {
    const restoring = started({ restored: true });
    expect(isRestoring(restoring)).toBe(true);
    expect(isRestoring(started())).toBe(false);
    expect(isRestoring(started({ restored: true }, succeeded(started()), 2))).toBe(false);
    const error = { stage: "game", kind: "wrong-file" } as const;
    expect(isRestoring(scoutReducer(restoring, { type: "load-failed", requestId: 1, error }))).toBe(
      false,
    );
  });
});

/** The error left once a save the players shown do not use was taken. */
const errorAfterSave = (error: ScoutState["error"]) =>
  scoutReducer({ ...initialScoutState, error }, { type: "unused-save", held: true, answered: true })
    .error;

describe("keeping a save that waits for a game", () => {
  it("marks the save while it is held", () => {
    const held = scoutReducer(initialScoutState, {
      type: "unused-save",
      held: true,
      answered: true,
    });
    expect(held.unusedSave).toBe(true);
    expect(
      scoutReducer(held, { type: "unused-save", held: false, answered: true }).unusedSave,
    ).toBe(false);
  });

  it("answers only the complaint that the save lacks a file", () => {
    expect(errorAfterSave({ stage: "save", kind: "missing-file" })).toBeNull();
    expect(errorAfterSave(null)).toBeNull();
    const locale = { stage: "locale", kind: "missing-file" } as const;
    expect(errorAfterSave(locale)).toBe(locale);
    const wrong = { stage: "save", kind: "wrong-file" } as const;
    expect(errorAfterSave(wrong)).toBe(wrong);
  });
});
