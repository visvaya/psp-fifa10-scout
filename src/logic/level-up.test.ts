import { describe, expect, it } from "vitest";
import { parseCareerSave } from "../data/career-save.ts";
import { parseEaDb } from "../data/ea-db.ts";
import { dueLevelUp, matchesToLevelUp, NO_LEVEL_UP, squadLevelUp } from "./level-up.ts";
import { buildPlainSave, buildScoutDb } from "./test-support/scout-db.ts";

const row = (playerid: number, levelUpXp: number, xp: Readonly<Record<string, number>>) =>
  Object.freeze({ playerid, level_up_xp: levelUpXp, ...xp });

/** The bars of the synthetic career, 7 in the user's squad, 8 in none and 158023 in another, with these growth rows. */
const barsOf = (...rows: readonly ReturnType<typeof row>[]) => {
  const db = parseEaDb(buildScoutDb());
  const save = parseCareerSave(db, buildPlainSave().dataBin);
  return squadLevelUp(db, new Map([...save, ["career_player_growth_xp", rows]]));
};

// match-growth.md section 4: the bar is level_up_xp out of 1000; the points the next level-up gives are
// one for every full 100 XP of each attribute.
describe("squadLevelUp", () => {
  it("reads the bar and counts the points of each attribute's full hundreds", () => {
    const barOf = barsOf(
      row(7, 640, { finishing_xp: 250, crossing_xp: 99, stamina_xp: 100, marking_xp: -40 }),
    );
    expect(barOf(7)).toEqual({ levelUpXp: 640, levelUpPoints: 3 });
  });

  it("keeps only the rows of the squad, not of players without a club or of another one", () => {
    const barOf = barsOf(row(7, 10, {}), row(8, 20, {}), row(158_023, 30, {}));
    expect(barOf(7)).toEqual({ levelUpXp: 10, levelUpPoints: 0 });
    expect([8, 158_023].map(barOf)).toEqual([NO_LEVEL_UP, NO_LEVEL_UP]);
  });
});

// CodeRabbit on #201: the points a capped OVR will not get must not count in columns, sorts and filters.
describe("dueLevelUp", () => {
  it("gives no points while his OVR has reached his potential", () => {
    const fields = { levelUpXp: 400, levelUpPoints: 2 };
    expect(dueLevelUp(fields, 80, 80)).toEqual({ levelUpXp: 400, levelUpPoints: 0 });
    expect(dueLevelUp(fields, 79, 80)).toBe(fields);
    expect(dueLevelUp(NO_LEVEL_UP, 80, 80)).toBe(NO_LEVEL_UP);
  });
});

describe("matchesToLevelUp", () => {
  // Measured: 15 to 53 XP a match for a player who plays (match-growth.md section 4).
  it("ranges the matches to 1000 between the most and the least XP a match", () => {
    expect(matchesToLevelUp(640)).toEqual({ fewest: 7, most: 24 });
    expect(matchesToLevelUp(990)).toEqual({ fewest: 1, most: 1 });
  });

  it("needs no match once the bar is full", () => {
    expect(matchesToLevelUp(1000)).toEqual({ fewest: 0, most: 0 });
    expect(matchesToLevelUp(1180)).toEqual({ fewest: 0, most: 0 });
  });
});
