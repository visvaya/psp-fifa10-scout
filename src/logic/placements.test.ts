import { describe, expect, it } from "vitest";
import type { CareerSave } from "../data/career-save.ts";
import { parseEaDb } from "../data/ea-db.ts";
import { buildEaDb } from "../data/test-support/synthetic-ea-db.ts";
import { careerLinks, placementsOf, teamFields, teamsById } from "./placements.ts";
import { table } from "./test-support/player-fixtures.ts";

const DB = parseEaDb(
  buildEaDb([
    // Data rows, alike by nature. jscpd:ignore-start
    table("leagues", [
      { leagueid: 1, leaguename: "First", level: 1, leagueprestige: 10 },
      { leagueid: 2, leaguename: "Second", level: 2, leagueprestige: 5 },
      { leagueid: 78, leaguename: "International", level: 5, leagueprestige: 0 },
    ]),
    table("teams", [
      { teamid: 10, teamname: "Up", overallrating: 60, internationalprestige: 3 },
      { teamid: 20, teamname: "Down", overallrating: 70, internationalprestige: 4 },
      { teamid: 30, teamname: "Country", overallrating: 80, internationalprestige: 9 },
    ]),
    table("leagueteamlinks", [
      { leagueid: 2, teamid: 10 },
      { leagueid: 1, teamid: 20 },
      { leagueid: 78, teamid: 30 },
    ]),
    table("teamplayerlinks", [
      { teamid: 10, playerid: 1, yearcontractvalidtil: 2012 },
      { teamid: 30, playerid: 1, yearcontractvalidtil: 0 },
      // A club link of fifa.db that a career does not take, the save knowing the clubs.
      { teamid: 10, playerid: 2, yearcontractvalidtil: 2012 },
    ]),
    // jscpd:ignore-end
  ]),
);

/** A team's league name and its league plus team prestige. */
const league = (teams: ReturnType<typeof teamsById>, id: number) => {
  const team = teams.get(id);
  return team && [team.leagueName, team.prestige];
};

describe("teamsById", () => {
  // Promotion and relegation: a career save keeps the club leagues, not the national teams' links.
  it("takes the club leagues from the save and the rest from fifa.db", () => {
    const save: CareerSave = new Map([
      [
        "leagueteamlinks",
        [
          { leagueid: 1, teamid: 10 },
          { leagueid: 2, teamid: 20 },
        ],
      ],
    ]);
    const career = teamsById(DB, save);
    expect(league(career, 10)).toEqual(["First", 13]);
    expect(league(career, 20)).toEqual(["Second", 9]);
    expect(league(career, 30)).toEqual(["International", 9]);
    expect(league(teamsById(DB), 10)).toEqual(["Second", 8]);
  });
});

describe("teamFields", () => {
  // The two prestige values the price and wage formulas add up, each as the game stores it.
  it("shows the club's league prestige and team prestige apart, none without a club", () => {
    const team = teamsById(DB).get(10);
    const link = { teamid: 10, playerid: 1, jerseynumber: 4, yearcontractvalidtil: 2012 };
    expect(team && teamFields({ club: { team, link } }, false)).toMatchObject({
      leaguePrestige: 5,
      clubPrestige: 3,
    });
    expect(teamFields({}, false)).toMatchObject({ leaguePrestige: null, clubPrestige: null });
  });
});

describe("careerLinks", () => {
  // A career save keeps the club links only: the national teams come from fifa.db.
  it("adds fifa.db's national-team links to the save's club links", () => {
    const save: CareerSave = new Map([
      ["teamplayerlinks", [{ teamid: 20, playerid: 1, yearcontractvalidtil: 2014 }]],
    ]);
    const placement = placementsOf(careerLinks(DB, save), teamsById(DB, save)).get(1);
    expect(placement?.club?.team.name).toBe("Down");
    expect(placement?.national?.name).toBe("Country");
    expect(placementsOf(careerLinks(DB, save), teamsById(DB, save)).has(2)).toBe(false);
  });
});

const link = (teamid: number) => ({ teamid, playerid: 1, yearcontractvalidtil: 2012 });
const placed = (...teams: number[]) => placementsOf(teams.map(link), teamsById(DB)).get(1);

describe("placementsOf", () => {
  it("keeps the first club of a player and puts no second club among his teams", () => {
    expect(placed(20, 10)).toMatchObject({ club: { team: { name: "Down" } } });
    expect(placed(20, 10)?.national).toBeUndefined();
  });

  it("takes a national team for a team and not for a club", () => {
    expect(placed(30)?.national?.name).toBe("Country");
    expect(placed(30)?.club).toBeUndefined();
  });
});
