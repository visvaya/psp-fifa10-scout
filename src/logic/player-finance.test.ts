import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { careerManager, parseCareerSave, seasonStartDate } from "../data/career-save.ts";
import type { CareerSave } from "../data/career-save.ts";
import { parseEaDb } from "../data/ea-db.ts";
import type { EaDbRow } from "../data/ea-db.ts";
import { buildEaDb } from "../data/test-support/synthetic-ea-db.ts";
import { facetOptions } from "./facets.ts";
import { filterPlayers } from "./filter-players.ts";
import { valueIn, valueRangeIn } from "./player-finance.ts";
import { baseOverall, CURVE_COLUMNS } from "./overall-rating.ts";
import { buildPlayers } from "./players.ts";
import type { Player } from "./players.ts";
import { attributes, floatBits, playerRow, table } from "./test-support/player-fixtures.ts";
import { roundMoney, roundPrice } from "./test-support/money.ts";
import { priceInEuro, wageInEuro } from "./transfer-price.ts";
import type { PriceInput } from "./transfer-price.ts";

const daysSince1582 = (year: number, month: number, day: number): number =>
  (Date.UTC(year, month - 1, day) - Date.UTC(1582, 9, 14)) / 86_400_000;

const ATTRIBUTES = attributes(80);
const PHYSICAL = { acceleration: 80, sprintspeed: 80, reflexes: 80, stamina: 80, strength: 80 };
const FREE_AGENT_TEAM = 111_259;

/** A `curves` row: the value at each age 15..45. */
const curveRow = (id: number, value: (age: number) => number) => ({
  id,
  ...Object.fromEntries(CURVE_COLUMNS.map((column, index) => [column, value(15 + index)])),
});

/** OVR as a striker now, and in five years with skills 40 % higher (at most the potential 90). */
const OVERALL = baseOverall(ATTRIBUTES, 29);
const OVERALL_IN_5_YEARS = baseOverall(attributes(90, PHYSICAL), 29);
const USER_TEAM = 1873;

const DB = parseEaDb(
  buildEaDb([
    table("leagues", [{ leagueid: 53, leaguename: "League", level: 1, leagueprestige: 12 }]),
    table("teams", [
      { teamid: 241, teamname: "Club", overallrating: 80, internationalprestige: 9 },
      { teamid: USER_TEAM, teamname: "User", overallrating: 60, internationalprestige: 4 },
    ]),
    table("leagueteamlinks", [
      { leagueid: 53, teamid: 241 },
      { leagueid: 53, teamid: USER_TEAM },
    ]),
    table("country", [{ countryid: 1, countryname: "Country" }]),
    table(
      "players",
      [1, 3, 4, 5, 6, 7, 8, 9].map((playerid) =>
        playerRow({
          playerid,
          birthdate: daysSince1582(1985, 1, 15),
          preferredposition1: 29,
          potential: 90,
          playingstyle: 13,
          internationalreputation: 4,
          // Player 6 retires after the season of his peak, player 3 a season later.
          retirementage: { 3: 31, 6: 30 }[playerid] ?? 35,
          ...ATTRIBUTES,
        }),
      ),
    ),
    table("teamplayerlinks", [
      { teamid: 241, playerid: 1, jerseynumber: 1, position: 33, yearcontractvalidtil: 2012 },
    ]),
    ...["playerstats", "career_youth_accademy", "career_transfer_list"].map((name) => ({
      name,
      u32: ["playerid"],
      rows: [],
    })),
    table("career_players_grown_attributes", [{ playerid: 0, potential_delta: 0 }]),
    // Skills (curve 3) rise by 40 % from age 29: only the OVR in five years grows.
    table("curves", [curveRow(1, () => 50), curveRow(3, (age) => (age >= 29 ? 70 : 50))]),
  ]),
);

const row = (values: Readonly<Record<string, number | string>>): EaDbRow => Object.freeze(values);

const link = (playerid: number, teamid: number, year: number): EaDbRow =>
  row({ playerid, teamid, jerseynumber: playerid, position: 33, yearcontractvalidtil: year });

const SAVE: CareerSave = new Map([
  [
    "team_manager",
    [
      row({
        team_id: USER_TEAM,
        firstname: "A",
        surname: "B",
        last_game_number: daysSince1582(2009, 7, 25) * 1024,
        currency: 0,
        prestige: 0,
        upgrade_fin: 0,
      }),
    ],
  ],
  [
    "teamplayerlinks",
    [
      link(1, 241, 2012),
      link(3, 241, 2009),
      link(4, USER_TEAM, 2011),
      link(5, FREE_AGENT_TEAM, 2009),
      link(6, 5000, 2012), // a team in no league: no club
      // On loan: the link's year is never the contract's end (2005 or a renewal year).
      link(7, 241, 2005),
      link(8, USER_TEAM, 2011),
      link(9, 241, 2014),
    ],
  ],
  [
    "career_extra_user_team_info",
    // Player 1 has left the user's squad: his stored wage no longer counts.
    // Players 7 and 8, lent by the user's club or to it, keep their rows; a row for player 9, lent
    // between two other clubs, does not count.
    [4, 1, 7, 8, 9].map((playerid) =>
      row({ playerid, wage: floatBits(1234), bonus: 0, bonus_type: 0, contract_status: 0 }),
    ),
  ],
  [
    "career_loaned_list",
    [
      row({ playerid: 7, oldteamid: USER_TEAM }),
      row({ playerid: 8, oldteamid: 241 }),
      row({ playerid: 9, oldteamid: 5000 }),
    ],
  ],
]);

const careerPlayers = (): readonly Player[] => buildPlayers(DB, SAVE);
const byId = (id: number): Player | undefined => careerPlayers().find((player) => player.id === id);
/** The player in the season of his peak; built per call, as Stryker credits only code run inside a test. */
const atPeak = (id: number): Player | undefined =>
  buildPlayers(DB, SAVE, undefined, { afterSigning: false, atPeak: true }).find(
    (player) => player.id === id,
  );

/** Age 24 on 2009-07-25, three years left at a club of prestige 12 + 9. */
const input = (overrides: Partial<PriceInput> = {}): PriceInput => ({
  positionCode: 29,
  overall: OVERALL,
  overallIn5Years: OVERALL_IN_5_YEARS,
  age: 24,
  contractYearsLeft: 3,
  internationalReputation: 4,
  playingStyle: 13,
  prestige: 21,
  ...overrides,
});

/** His price at his peak on a contract of this many years, at the prestige `input` has. */
const peakPrice = (id: number, contractYearsLeft: number) => {
  const { age, overall, overallByAge } = atPeak(id) ?? { age: 0, overall: 0, overallByAge: [] };
  const overallIn5Years = overallByAge[5] ?? 0;
  return priceInEuro(input({ age, overall, overallIn5Years, contractYearsLeft }));
};

describe("career prices and wages", () => {
  it("prices a club player at his preferred position, now and in five years", () => {
    expect(OVERALL_IN_5_YEARS).toBeGreaterThan(OVERALL);
    expect(byId(1)).toMatchObject({
      overall: OVERALL,
      price: roundPrice(priceInEuro(input())),
      wage: roundPrice(wageInEuro(input(), false)),
      storedWage: false,
    });
  });

  it("prices a contract that has run out at 0, its wage with the free-transfer factor", () => {
    const expired = input({ contractYearsLeft: 0 });
    expect(roundPrice(wageInEuro(expired, true))).toBeGreaterThan(
      roundPrice(wageInEuro(expired, false)),
    );
    expect(byId(3)).toMatchObject({
      price: 0,
      wage: roundPrice(wageInEuro(expired, true)),
      storedWage: false,
    });
  });

  it("keeps the stored wage of the user's squad", () => {
    expect(byId(4)).toMatchObject({ wage: 1230, storedWage: true });
    expect(byId(4)?.price).toBe(
      roundPrice(priceInEuro(input({ contractYearsLeft: 2, prestige: 16 }))),
    );
  });

  it("gives a free agent prestige from his OVR", () => {
    const free = input({ contractYearsLeft: 0, prestige: 2 * Math.floor(OVERALL / 5) });
    expect(byId(5)).toMatchObject({
      price: 0,
      wage: roundPrice(wageInEuro(free, true)),
      storedWage: false,
    });
  });

  // Owner, 2026-11-09: a free agent's estimated value once he joins the user's club, which takes the
  // prestige of that club and the contract the offer gives (1 to 5 years).
  it("values a free agent as if he signed for the user's club, for each contract length", () => {
    expect(byId(5)?.signedValuesEuro).toEqual(
      [1, 2, 3, 4, 5].map((years) =>
        priceInEuro(input({ contractYearsLeft: years, prestige: 16 })),
      ),
    );
    expect(byId(1)?.signedValuesEuro).toBeNull();
    expect(byId(4)?.signedValuesEuro).toBeNull();
  });

  it("gives the signed value for the offer's contract length, in the shown currency", () => {
    const player = byId(5);
    const twoYears = priceInEuro(input({ contractYearsLeft: 2, prestige: 16 }));
    expect(valueIn(player?.signedValuesEuro ?? null, 2, 0)).toBe(roundPrice(twoYears));
    expect(valueIn(player?.signedValuesEuro ?? null, 2, 1)).toBe(roundPrice(twoYears * 0.86));
    expect(valueIn(byId(1)?.signedValuesEuro ?? null, 2, 0)).toBeNull();
    // The range of the loaned player's values once back, in the shown currency.
    const back = byId(7)?.returnValuesEuro ?? null;
    const shown = [1, 2, 3, 4, 5].map((years) => valueIn(back, years, 0) ?? 0);
    expect(valueRangeIn(back, 0)).toEqual({
      lowest: Math.min(...shown),
      highest: Math.max(...shown),
    });
    expect(valueRangeIn(null, 0)).toBeNull();
  });

  it("prices in the save's currency, the stored wages too", () => {
    const [manager] = SAVE.get("team_manager") ?? [];
    const inPounds: CareerSave = new Map([
      ...SAVE,
      ["team_manager", [row({ ...manager, currency: 1 })]],
    ]);
    const player = (id: number) => buildPlayers(DB, inPounds).find((each) => each.id === id);
    expect(player(1)?.price).toBe(roundPrice(priceInEuro(input()) * 0.86));
    expect(player(4)?.wage).toBe(roundMoney(1234 * 0.86));
    // The euro amounts stay, so another currency can be shown without a new load.
    expect(player(1)?.priceEuro).toBe(priceInEuro(input()));
    expect(player(4)).toMatchObject({ wageEuro: 1234, storedWage: true });
  });

  // In April 2011 the game shows a contract to 2013 as three years: it counts from the season's first
  // year (2010/11), not from the calendar year.
  it("counts the contract years from the year the season started", () => {
    const [manager] = SAVE.get("team_manager") ?? [];
    const spring: CareerSave = new Map([
      ...SAVE,
      ["team_manager", [row({ ...manager, last_game_number: daysSince1582(2011, 4, 6) * 1024 })]],
      ["fixtures", [row({ game_number: daysSince1582(2010, 7, 24) * 1024 })]],
      ["teamplayerlinks", [link(1, 241, 2011)]],
    ]);
    const player = buildPlayers(DB, spring).find((each) => each.id === 1);
    const oneYear = input({ contractYearsLeft: 1, age: 26 });
    expect(player).toMatchObject({
      price: roundPrice(priceInEuro(oneYear)),
      wage: roundPrice(wageInEuro(oneYear, false)),
      // The shown years count from the same season as the price: 2011 from 2010/11 is one.
      contractYearsLeft: 1,
    });
  });

  // The save keeps no contract for a loaned player: no price, and a wage only from the user's records.
  it("keeps the stored wage of a player lent by the user's club or to it, without a price", () => {
    expect(byId(7)).toMatchObject({ price: null, wage: 1230, storedWage: true });
    expect(byId(8)).toMatchObject({ price: null, wage: 1230, storedWage: true });
  });

  // Owner, 2026-11-10: a loaned player's value once back. The season's turn renews his contract by one draw
  // of 1 to 5 years for everyone (game-knowledge: loans), so his price comes for each, next season, at his
  // parent club's prestige.
  it("prices a loaned player once back at his parent club, for each length the renewal can draw", () => {
    const fromUser = byId(7)?.returnValuesEuro;
    const fromClub = byId(8)?.returnValuesEuro;
    expect(fromUser).toHaveLength(5);
    expect(fromClub).toHaveLength(5);
    // Back at 241 (prestige 12 + 9) he is worth more than back at the user's club (12 + 4).
    expect(fromClub?.[2] ?? 0).toBeGreaterThan(fromUser?.[2] ?? Infinity);
    // A parent club in no league has no prestige to price him with; a player not on loan needs none.
    expect(byId(9)?.returnValuesEuro).toBeNull();
    expect(byId(1)?.returnValuesEuro).toBeNull();
  });

  it("leaves other loaned players without a price or a wage", () => {
    expect(byId(9)).toMatchObject({ price: null, wage: null, storedWage: false });
  });

  it("leaves the contract of a loaned player unknown, whatever year his link holds", () => {
    const players = careerPlayers();
    expect(players.filter((each) => each.loanedFromId !== null).map((each) => each.id)).toEqual([
      7, 8, 9,
    ]);
    expect([7, 8, 9].map((id) => byId(id)?.contractEndYear)).toEqual([null, null, null]);
    expect(facetOptions(players, {}).contractYears).toEqual([2009, 2011, 2012]);
    const endsBy2011 = filterPlayers(players, { ranges: { contractEndYear: { max: 2011 } } });
    expect(endsBy2011.map((each) => each.id)).toEqual([3, 4]);
  });

  // Owner, 2026-11-14 (roadmap 56(c)): the profile after a transfer to the user's club prices every
  // player outside the squad there: that club's prestige, a new contract of 1 to 5 years, the OVR after
  // signing; the market wage there too, which no contract length changes.
  it("values everyone outside the squad as signed for the user's club, after signing", () => {
    const signed = buildPlayers(DB, SAVE, undefined, { afterSigning: true, atPeak: false });
    const after = (id: number) => signed.find((each) => each.id === id);
    for (const id of [1, 5]) {
      const player = after(id);
      const there = input({
        overall: player?.overall ?? 0,
        overallIn5Years: player?.overallByAge[5] ?? 0,
        prestige: 16,
      });
      expect(player?.signedValuesEuro).toEqual(
        [1, 2, 3, 4, 5].map((years) => priceInEuro({ ...there, contractYearsLeft: years })),
      );
      expect(player?.signedWageEuro).toBe(wageInEuro(there, false));
    }
    // His own squad stays as it is; a loaned player's contract is unknown.
    expect([4, 7, 9].map((id) => after(id)?.signedWageEuro)).toEqual([null, null, null]);
    expect(after(4)?.signedValuesEuro).toBeNull();
    // Without the profile after a transfer, no wage there.
    expect(byId(1)?.signedWageEuro).toBeNull();
    expect(byId(5)?.signedWageEuro).toBeNull();
  });

  // Owner, 2026-11-14 (roadmap 123): at his peak, in that season, priced on the contract he wants then.
  it("prices a player at his peak in that season, on the contract he wants then", () => {
    // Curve 3 rises at 29: from 24 his peak is five seasons on.
    expect(atPeak(1)?.age).toBe(29);
    // Born 1985, retiring at 35, the season ending in 2015: id 1 wants (1 mod 5) + 1 = 2 years.
    expect(atPeak(1)?.priceEuro).toBe(peakPrice(1, 2));
    // Id 3 wants (3 mod 5) + 1 = 4 years today; retiring at 31, he has 1 left in 2015.
    expect(peakPrice(3, 1)).not.toBe(peakPrice(3, 4));
    expect(atPeak(3)?.priceEuro).toBe(peakPrice(3, 1));
    // The contract shown stays today's.
    expect(atPeak(1)?.contractYearsLeft).toBe(byId(1)?.contractYearsLeft);
  });

  it("prices a loaned player's return at his peak by his OVR then", () => {
    const values = atPeak(8)?.returnValuesEuro;
    expect(values).not.toEqual(byId(8)?.returnValuesEuro);
    expect(values).toEqual([1, 2, 3, 4, 5].map((years) => peakPrice(8, years)));
  });

  it("judges retirement at his peak by that season, at the same age as today", () => {
    expect(atPeak(1)?.seasonAge).toBe(29);
    expect(atPeak(1)?.lastSeasonAge).toBe(byId(1)?.lastSeasonAge);
    expect([1, 6].map((id) => byId(id)?.retiring)).toEqual([false, false]);
    expect([1, 6].map((id) => atPeak(id)?.retiring)).toEqual([false, true]);
  });

  it("keeps a loaned player as today after signing, whichever clubs lend him", () => {
    const signed = buildPlayers(DB, SAVE, undefined, { afterSigning: true, atPeak: false });
    for (const id of [7, 8, 9]) {
      const { potential, overallByCode, returnValuesEuro } = byId(id) ?? {};
      expect(signed.find((each) => each.id === id)).toMatchObject({
        potential,
        overallByCode,
        returnValuesEuro,
      });
    }
    expect(signed.find((each) => each.id === 1)?.potential).toBeGreaterThan(90);
  });

  it("leaves players without a club or without a save unpriced", () => {
    expect(byId(6)).toMatchObject({ price: null, wage: null });
    const base = buildPlayers(DB).find((player) => player.id === 1);
    expect(base).toMatchObject({ price: null, wage: null });
  });
});

// Game data never enters the repository. FIFA_DB_PATH and PSP_CAREER_SAVE (plain DATA.BIN) point at
// local copies; PSP_PRICE_REFERENCE at a JSON list of [player id, price] pairs read off the game's
// transfer-market screen for that save.
const realDbPath = process.env["FIFA_DB_PATH"] ?? "";
const realCareerPath = process.env["PSP_CAREER_SAVE"] ?? "";
const referencePath = process.env["PSP_PRICE_REFERENCE"] ?? "";

const as32 = (bits: number): number => {
  const view = new DataView(new ArrayBuffer(4));
  view.setUint32(0, bits, true);
  return view.getFloat32(0, true);
};

/** CPU fees are the unrounded price times 0.85..1.24 (CPU_BUY_PRICE_RANGE), then rounded; the price
 * and the fee are each rounded to two significant digits, which moves them by up to 5 % each. */
const CPU_FEE_RATIO = { lowest: 0.85, highest: 1.24, rounding: 0.05 } as const;

const isPricePair = (item: unknown): item is [number, number] =>
  Array.isArray(item) && item.length === 2 && item.every((value) => Number.isFinite(value));

const loadReal = () => {
  const db = parseEaDb(readFileSync(realDbPath));
  const save = parseCareerSave(db, readFileSync(realCareerPath));
  return { db, save };
};

const realPlayers = (): ReadonlyMap<number, Player> => {
  const { db, save } = loadReal();
  return new Map(buildPlayers(db, save).map((player) => [player.id, player]));
};

describe.runIf(existsSync(realDbPath) && existsSync(realCareerPath))("real career prices", () => {
  it("prices every club player with rounded prices", () => {
    const players = realPlayers();
    const priced = [...players.values()].filter((player) => player.price !== null);
    expect(priced.length).toBeGreaterThan(10_000);
    expect(priced.every((player) => roundPrice(player.price ?? -1) === player.price)).toBe(true);
    expect(priced.every((player) => (player.wage ?? 0) > 0)).toBe(true);
  });

  it.runIf(existsSync(referencePath))("matches the prices on the game's screen", () => {
    const players = realPlayers();
    const parsed: unknown = JSON.parse(readFileSync(referencePath, "utf8"));
    const reference = new Map(Array.isArray(parsed) ? parsed.filter(isPricePair) : []);
    const exact = [...reference].filter(([id, price]) => players.get(id)?.price === price);
    process.stdout.write(`Screen prices exact: ${String(exact.length)} of ${String(reference.size)}
`);
    expect(reference.size).toBeGreaterThan(0);
    expect(exact).toHaveLength(reference.size);
  });

  it("explains every CPU transfer fee in the save within the CPU's price band", () => {
    const { db, save } = loadReal();
    // A sold player's fee is priced at his old club with the fifa.db contract, on the save's date.
    const sold = (save.get("career_transfer_list") ?? []).filter(
      (entry) => Number(entry["sold"]) === 1 && as32(Number(entry["paid"])) > 1,
    );
    const atOldClub = buildPlayers(
      db,
      new Map([...save].filter(([name]) => name !== "teamplayerlinks")),
    );
    const before = new Map(atOldClub.map((player) => [player.id, player.price ?? 0]));
    const { lowest, highest, rounding } = CPU_FEE_RATIO;
    // In later seasons a fifa.db contract has often run out: the clubs renewed it, and the contract at
    // the sale is not in the save, so that fee says nothing about the formula.
    const seasonYear = seasonStartDate(db, save).getUTCFullYear();
    // The contract of the club the player is priced at, not any of his links (a national team's too).
    const contracts = new Map(atOldClub.map((player) => [player.id, player.contractEndYear ?? 0]));
    const priced = sold.filter(
      (entry) => (contracts.get(Number(entry["playerid"])) ?? 0) > seasonYear,
    );
    expect(priced.every((entry) => (before.get(Number(entry["playerid"])) ?? 0) > 0)).toBe(true);
    const ratios = priced.map(
      (entry) => as32(Number(entry["paid"])) / (before.get(Number(entry["playerid"])) ?? 0),
    );
    const fits = ratios.filter(
      (ratio) =>
        ratio >= (lowest * (1 - rounding)) / (1 + rounding) &&
        ratio <= (highest * (1 + rounding)) / (1 - rounding),
    );
    process.stdout.write(
      `CPU fees within the band: ${String(fits.length)} of ${String(priced.length)} (${String(sold.length - priced.length)} with an unknown contract)
`,
    );
    expect(fits).toHaveLength(priced.length);
  });

  it("keeps the stored wages of the user's squad", () => {
    const { db, save } = loadReal();
    const { teamId } = careerManager(db, save);
    const players = new Map(buildPlayers(db, save).map((player) => [player.id, player]));
    // Players who have left the squad keep a row here but get the market estimate.
    const stored = (save.get("career_extra_user_team_info") ?? []).filter(
      (entry) => players.get(Number(entry["playerid"]))?.clubId === teamId,
    );
    const kept = stored.filter((entry) => {
      const player = players.get(Number(entry["playerid"]));
      return player?.wage === roundMoney(as32(Number(entry["wage"]))) && player.storedWage;
    });
    expect(stored.length).toBeGreaterThan(0);
    expect(kept).toHaveLength(stored.length);
  });
});
