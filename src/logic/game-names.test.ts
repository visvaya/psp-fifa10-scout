import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { MockInstance } from "vitest";
import { countryKey, labelKey, leagueKey, teamKey, textKey } from "../data/game-locale.ts";
import {
  activeLanguage,
  collatorFor,
  gameNamesOf,
  languageLabel,
  localizePlayers,
  positionNameIn,
} from "./game-names.ts";
import { nameCollator } from "./player-names.ts";
import { OUTSIDE_ELEVEN } from "./roles.ts";
import { testPlayer } from "./test-support/player-fixtures.ts";

const TABLE = new Map([
  [teamKey(21, 0), "Bayern Monachium"],
  [teamKey(21, 1), "Bayern"],
  [teamKey(1353, 0), "Polska"],
  [leagueKey(19, 0), "Bundesliga"],
  [leagueKey(19, 3), "Niemcy"],
  [leagueKey(76, 0), "Reszta Świata"],
  [leagueKey(8, 3), "Kraj bez ligi"],
  [countryKey(37), "Polska"],
  [labelKey("GK"), "BR"],
  [labelKey("RCDM"), "PŚPD"],
  [textKey(1592), "Bramkarz"],
  [textKey(1621), "Czyściciel pola"],
]);

describe("gameNamesOf", () => {
  it("names teams, leagues with their country and countries, skipping missing keys", () => {
    expect(
      gameNamesOf(TABLE, { teams: [21, 1353, 5], leagues: [19, 76, 7, 8], countries: [37, 0] }),
    ).toStrictEqual({
      teams: { 21: "Bayern Monachium", 1353: "Polska" },
      leagues: { 19: "Bundesliga (Niemcy)", 76: "Reszta Świata" },
      countries: { 37: "Polska" },
      positions: { 0: "BR", 10: "PŚPD" },
      positionNames: { 0: "Bramkarz", 1: "Czyściciel pola" },
    });
  });
});

describe("positionNameIn", () => {
  it("names a position in the game language, else by the game's English name", () => {
    const names = {
      teams: {},
      leagues: {},
      countries: {},
      positions: { 0: "BR" },
      positionNames: {},
    };
    expect(positionNameIn(names, 0)).toBe("BR");
    expect(positionNameIn(names, 10)).toBe("RCDM");
    expect(positionNameIn(null, 0)).toBe("GK");
  });

  it("adds the English name where the abbreviation is another position's English one", () => {
    const names = {
      teams: {},
      leagues: {},
      countries: {},
      // Polish: ST is the sweeper (English ST: striker), LS the left winger (English LS: left striker).
      positions: { 1: "ST", 20: "LS", 30: "N", 31: "LN" },
      positionNames: {},
    };
    expect([1, 20, 30, 31].map((code) => positionNameIn(names, code))).toEqual([
      "ST (ang. SW)",
      "LS (ang. LWM)",
      "N",
      "LN",
    ]);
  });

  it("adds the English name where the language gives two positions one abbreviation", () => {
    const names = {
      teams: {},
      leagues: {},
      countries: {},
      positions: { 26: "PN", 29: "PN" },
      positionNames: {},
    };
    expect(positionNameIn(names, 26)).toBe("PN (ang. RF)");
    expect(positionNameIn(names, 29)).toBe("PN (ang. RS)");
    const partial = {
      teams: {},
      leagues: {},
      countries: {},
      positions: { 20: "LS" },
      positionNames: {},
    };
    expect(positionNameIn(partial, 20)).toBe("LS (ang. LWM)");
    expect(positionNameIn(partial, 31)).toBe("LS");
  });
});

describe("localizePlayers", () => {
  const names = {
    teams: { 21: "Bayern Monachium", 1353: "Polska" },
    leagues: { 19: "Bundesliga (Niemcy)" },
    countries: { 37: "Polska" },
    positions: { 17: "ŚP" },
    positionNames: {},
  };

  it("replaces the club, league, national team, nationality and position names it knows", () => {
    const players = [
      testPlayer({
        clubId: 21,
        leagueId: 19,
        nationalTeamId: 1353,
        nationalTeamName: "Poland",
        nationalityId: 37,
        positionCode: 17,
        loanedFromId: 21,
        loanedFromName: "FC Bayern",
      }),
      testPlayer({
        id: 2,
        clubId: 5,
        clubName: "Other",
        leagueId: 7,
        nationalityId: 9,
        positionCode: 0,
        positionName: "GK",
      }),
    ];
    const [known, unknown] = localizePlayers(players, names);
    expect(known).toMatchObject({
      clubName: "Bayern Monachium",
      leagueName: "Bundesliga (Niemcy)",
      nationalTeamName: "Polska",
      nationalityName: "Polska",
      positionName: "ŚP",
      loanedFromName: "Bayern Monachium",
    });
    expect(unknown).toEqual(players[1]);
  });

  it("names the best peak position in the game language, or keeps its name", () => {
    const peak = { bestPeak: 80, bestPeakGain: 5 };
    const [known, unknown, none] = localizePlayers(
      [
        testPlayer({ ...peak, bestPeakCode: 17, bestPeakName: "CM" }),
        testPlayer({ id: 2, ...peak, bestPeakCode: 0, bestPeakName: "GK" }),
        testPlayer({ id: 3 }),
      ],
      names,
    );
    expect(known?.bestPeakName).toBe("ŚP");
    expect(unknown?.bestPeakName).toBe("GK");
    expect(none?.bestPeakName).toBeNull();
  });

  it("names the positions of a role and the targets in the game language", () => {
    // 2. at CM (code 17), slot 6 of the formation; 1. at GK, slot 0.
    const [club, other] = localizePlayers(
      [
        testPlayer({ role: 2 * 1024 + 6 * 32 + 17, roleName: "2. CM" }),
        testPlayer({ id: 2, target: 1024, peakTarget: 2 * 1024 + 6 * 32 + 17 }),
      ],
      names,
    );
    expect(club?.roleName).toBe("2. ŚP");
    expect(other).toMatchObject({ roleName: null, targetName: "1. GK", peakTargetName: "2. ŚP" });
  });

  // Owner, 2026-11-14: the card read „1. CPS” as the role and „RWB” as the slot in the best eleven.
  it("names the slot in the best eleven in the game language, as the role beside it", () => {
    const [placed, outside] = localizePlayers(
      [
        testPlayer({ bestEleven: 6 * 32 + 17, bestElevenName: "CM" }),
        testPlayer({ id: 2, bestEleven: OUTSIDE_ELEVEN }),
      ],
      names,
    );
    expect(placed?.bestElevenName).toBe("ŚP");
    expect(outside?.bestElevenName).toBeNull();
  });

  it("names a misleading position by its bare abbreviation, as the list's narrow column shows it", () => {
    const polish = { ...names, positions: { 1: "ST", 30: "N" } };
    const [sweeper] = localizePlayers(
      [testPlayer({ positionCode: 1, positionName: "SW" })],
      polish,
    );
    expect(sweeper?.positionName).toBe("ST");
  });

  it("keeps clubless players clubless and returns the players unchanged without names", () => {
    const players = [
      testPlayer({ clubId: null, clubName: null, leagueId: null, leagueName: null }),
    ];
    expect(localizePlayers(players, names)[0]).toMatchObject({ clubName: null, leagueName: null });
    expect(localizePlayers(players, null)).toBe(players);
  });

  it("orders player names in the language's collation", () => {
    const players = [
      testPlayer({ id: 1, name: "Hrubý", nameOrder: 1 }),
      testPlayer({ id: 2, name: "Chalupa", nameOrder: 0 }),
    ];
    const czech = localizePlayers(players, null, collatorFor("cze_cz"));
    expect(czech.map((player) => [player.id, player.nameOrder])).toEqual([
      [1, 0],
      [2, 1],
    ]);
    expect(localizePlayers(players, null, nameCollator())).toBe(players);
    expect(localizePlayers(players, null, collatorFor("pol_pl"))).toBe(players);
  });
});

describe("loading the module afresh", () => {
  // The module is loaded in a hook, not in the test: loaded in a test, its constant tables would count
  // as survivors of that one test, where Stryker otherwise leaves them out as static.
  let collator: MockInstance<typeof Intl.Collator>;
  let fresh: { localizePlayers: typeof localizePlayers; collatorFor: typeof collatorFor };
  beforeAll(async () => {
    collator = vi.spyOn(Intl, "Collator");
    vi.resetModules();
    fresh = await import("./game-names.ts");
  });
  afterAll(() => {
    collator.mockRestore();
  });

  it("ranks another language's names without building the Polish collator", () => {
    fresh.localizePlayers([testPlayer({ id: 1 })], null, fresh.collatorFor("cze_cz"));
    expect(collator.mock.calls).toEqual([["cs"]]);
  });
});

describe("languages", () => {
  const NAMES = { teams: {}, leagues: {}, countries: {}, positions: {}, positionNames: {} };

  it("labels the known languages and shows others by code", () => {
    expect(languageLabel("pol_pl")).toBe("Polski");
    expect(languageLabel("cze_cz")).toBe("Čeština");
    expect(languageLabel("hun_hu")).toBe("Magyar");
    expect(languageLabel("eng_us")).toBe("English");
    expect(languageLabel("ger_de")).toBe("ger_de");
  });

  it("picks the game language matching the browser, else none", () => {
    const languages = { ger_de: NAMES, cze_cz: NAMES, eng_us: NAMES, pol_pl: NAMES };
    expect(activeLanguage({ languages }, ["pl-PL", "en"])).toBe("pol_pl");
    expect(activeLanguage({ languages }, ["de-DE", "cs"])).toBe("cze_cz");
    expect(activeLanguage({ languages }, ["de-DE"])).toBeNull();
    expect(activeLanguage({ languages: {} }, ["pl"])).toBeNull();
  });

  it("collates in the language's order, Polish for the fifa.db names", () => {
    const words = ["Ch", "H", "Ł", "M"];
    expect([...words].sort(collatorFor("cze_cz").compare)).toEqual(["H", "Ch", "Ł", "M"]);
    expect([...words].sort(collatorFor(null).compare)).toEqual(["Ch", "H", "Ł", "M"]);
    expect(collatorFor(null)).toBe(nameCollator());
    expect(collatorFor("ger_de")).toBe(nameCollator());
  });
});
