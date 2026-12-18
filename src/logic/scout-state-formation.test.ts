import { describe, expect, it } from "vitest";
import { initialScoutState, scoutReducer } from "./scout-state.ts";
import type { ScoutState } from "./scout-state.ts";
import { OUTSIDE_ELEVEN } from "./roles.ts";
import { TEST_CAREER, testPlayer } from "./test-support/player-fixtures.ts";

/** "1." and "2." at code 5, slot 2 of the formation 0, 3, 5. */
const [FIRST_AT_5, SECOND_AT_5] = [1024 + 64 + 5, 2 * 1024 + 64 + 5];
const LISTS = {
  role: [FIRST_AT_5],
  squadState: ["toSell"],
  target: [FIRST_AT_5],
  peakTarget: [SECOND_AT_5],
} as const;

/** A finished load of a career whose formation has these codes. */
const loadCareer = (from: ScoutState, formationCodes: readonly number[]): ScoutState =>
  scoutReducer(scoutReducer(from, { type: "load-started", requestId: 1 }), {
    type: "load-succeeded",
    requestId: 1,
    players: [testPlayer()],
    myTeamId: 5,
    career: { ...TEST_CAREER, formationCodes },
    curves: new Map(),
    languages: {},
    attachedLanguage: null,
  });

/** The four lists set after a career of 0, 3, 5; the peak target needs the potential shown. */
const filtered = (): ScoutState =>
  scoutReducer(
    loadCareer(
      scoutReducer(initialScoutState, { type: "potential-shown", shown: true }),
      [0, 3, 5],
    ),
    { type: "filters-changed", filters: { text: "a", lists: LISTS } },
  );

describe("a load of another career save", () => {
  it("keeps the role and target filters under the same formation", () => {
    expect(loadCareer(filtered(), [0, 3, 5]).filters).toEqual({ text: "a", lists: LISTS });
  });

  it("drops the role and target filters, not the state, under another formation", () => {
    for (const codes of [
      [0, 3, 4],
      [0, 5, 3],
    ]) {
      expect(loadCareer(filtered(), codes).filters).toEqual({
        text: "a",
        lists: { squadState: ["toSell"] },
      });
    }
  });
});

/** Stored preferences with one role in the filter, restored before any career. */
const restoredRole = (role: number) =>
  scoutReducer(initialScoutState, {
    type: "preferences-restored",
    preferences: {
      filters: { lists: { role: [role] } },
      sort: initialScoutState.sort,
      showPotential: false,
    },
  });

describe("the first career after the stored filters are restored", () => {
  it("drops a role its formation lacks and keeps one it has", () => {
    expect(loadCareer(restoredRole(FIRST_AT_5), [0, 3, 4]).filters).toEqual({});
    const at3 = 1024 + 32 + 3;
    expect(loadCareer(restoredRole(at3), [0, 3, 4]).filters).toEqual({ lists: { role: [at3] } });
  });
});

describe("a filter set loaded after the formation changed", () => {
  /** Slot values of 0, 3, 5: "1." at 3 (slot 1) and at 5 (slot 2), and a place at 4, outside it. */
  const [AT_3, AT_5, OUTSIDE_AT_4] = [1024 + 32 + 3, 1024 + 64 + 5, 1024 + 96 + 4];
  const lists = {
    role: [AT_3, AT_5, OUTSIDE_AT_4],
    target: [AT_5],
    squadState: ["toSell"],
  } as const;
  const filters = { lists, excludedLists: { target: true } } as const;

  const loadedSet = (codes: readonly number[], bestEleven: readonly number[] = []) =>
    scoutReducer(
      {
        ...loadCareer(initialScoutState, codes),
        filterSets: [
          {
            name: "A",
            filters: bestEleven.length === 0 ? filters : { lists: { bestEleven } },
            sort: initialScoutState.sort,
          },
        ],
      },
      { type: "filter-set-loaded", name: "A" },
    );

  it("keeps every value under the formation it was saved in", () => {
    expect(loadedSet([0, 3, 5]).filters).toEqual(filters);
  });

  it("drops the values no slot gives now, the set itself kept", () => {
    const back = loadedSet([0, 3, 4, 5]);
    expect(back.filters).toEqual({ lists: { role: [AT_3], squadState: ["toSell"] } });
    expect(back.filterSets?.[0]?.filters).toEqual(filters);
  });

  it("keeps the players outside the best eleven under any formation, and none without one", () => {
    expect(loadedSet([0, 4], [32 + 3, OUTSIDE_ELEVEN]).filters).toEqual({
      lists: { bestEleven: [OUTSIDE_ELEVEN] },
    });
    expect(loadedSet([], [OUTSIDE_ELEVEN]).filters).toEqual({});
  });
});
