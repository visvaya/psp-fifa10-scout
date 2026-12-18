import { describe, expect, it } from "vitest";
import { TIE_RULES } from "./best-peak.ts";
import { initialScoutState } from "./scout-state.ts";
import { tieOrderAfter, tiesBroken } from "./tie-order.ts";
import { TEST_CAREER, testPlayer } from "./test-support/player-fixtures.ts";

describe("tiesBroken", () => {
  it("leaves the players as they are without a career, and none without players", () => {
    const players = [testPlayer({ id: 1 })];
    expect(tiesBroken({ players, career: null }, TIE_RULES)).toBe(players);
    expect(tiesBroken({ players: null, career: TEST_CAREER }, TIE_RULES)).toBeNull();
  });
});

describe("tieOrderAfter", () => {
  it("returns the state itself while the order is the one it was", () => {
    const state = { ...initialScoutState, players: [testPlayer({ id: 1 })], career: TEST_CAREER };
    expect(tieOrderAfter(state, state)).toBe(state);
  });
});
