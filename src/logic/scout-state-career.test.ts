// A filter that needs a career cannot apply to a game loaded without a save: it is ignored and not counted.
import { describe, expect, it } from "vitest";
import { listedCount } from "./effective-filters.ts";
import { initialScoutState, scoutReducer } from "./scout-state.ts";
import { testPlayer } from "./test-support/player-fixtures.ts";

describe("career filters without a career", () => {
  it("ignores the filter set after a game without a save", () => {
    const started = scoutReducer(initialScoutState, { type: "load-started", requestId: 1 });
    const loaded = scoutReducer(started, {
      type: "load-succeeded",
      requestId: 1,
      players: [testPlayer({ id: 1 }), testPlayer({ id: 2, clubId: 7 })],
      myTeamId: null,
      career: null,
      curves: new Map(),
      languages: {},
      attachedLanguage: null,
    });
    const changed = scoutReducer(loaded, {
      type: "filters-changed",
      filters: { ranges: { price: { min: 1 }, age: { max: 25 } }, myClub: "only" },
    });
    expect(changed.filters).toEqual({ ranges: { age: { max: 25 } } });
    // The age range still applies; the career filters hide nobody.
    expect(listedCount(changed)).toBe(2);
  });
});
