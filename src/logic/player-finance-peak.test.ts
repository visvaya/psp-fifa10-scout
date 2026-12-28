import { describe, expect, it } from "vitest";
import { parseEaDb } from "../data/ea-db.ts";
import { parseCareerSave } from "../data/career-save.ts";
import type { CareerSave } from "../data/career-save.ts";
import { buildPlayers } from "./players.ts";
import type { Player } from "./players.ts";
import { SCOUT_CONFIG } from "./config.ts";
import { CURVE_COLUMNS } from "./overall-rating.ts";
import { attributes, floatBits, playerRow, table } from "./test-support/player-fixtures.ts";
import { roundMoney, roundPrice } from "./test-support/money.ts";
import { buildPlainSave, buildScoutDb, SCOUT_USER_TEAM_ID } from "./test-support/scout-db.ts";
import { wageInEuro } from "./transfer-price.ts";

const PLAYER_FIELDS = {
  birthdate: 146_921,
  preferredposition1: 29,
  potential: 90,
  playingstyle: 13,
  internationalreputation: 4,
  ...attributes(80),
} as const;

const CURVE_COLUMNS_ROW = (id: number, value: (age: number) => number) => ({
  id,
  ...Object.fromEntries(CURVE_COLUMNS.map((column, index) => [column, value(15 + index)])),
});

const DB = parseEaDb(
  buildScoutDb([
    table(
      "players",
      [3, 7, 10, 11, 12].map((playerid) =>
        playerRow({
          playerid,
          ...PLAYER_FIELDS,
          // Players 10 to 12 retire after the season of their peak.
          retirementage: playerid >= 10 ? 30 : 35,
        }),
      ),
    ),
    table("teamplayerlinks", [
      { teamid: 241, playerid: 3, jerseynumber: 3, position: 33, yearcontractvalidtil: 2009 },
      { teamid: 241, playerid: 7, jerseynumber: 7, position: 33, yearcontractvalidtil: 2005 },
      { teamid: 241, playerid: 10, jerseynumber: 10, position: 33, yearcontractvalidtil: 2012 },
      {
        teamid: SCOUT_USER_TEAM_ID,
        playerid: 11,
        jerseynumber: 11,
        position: 33,
        yearcontractvalidtil: 2012,
      },
      {
        teamid: SCOUT_CONFIG.freeAgentTeamId,
        playerid: 12,
        jerseynumber: 12,
        position: 33,
        yearcontractvalidtil: 2009,
      },
    ]),
    table(
      "career_extra_user_team_info",
      [7, 11].map((playerid) => ({
        playerid,
        wage: floatBits(1234),
        bonus: 0,
        bonus_type: 0,
        contract_status: 0,
      })),
    ),
    table("career_loaned_list", [{ playerid: 7, oldteamid: SCOUT_USER_TEAM_ID }]),
    table("curves", [
      CURVE_COLUMNS_ROW(1, () => 50),
      CURVE_COLUMNS_ROW(3, (age) => (age >= 29 ? 70 : 50)),
    ]),
  ]),
);

const SAVE: CareerSave = parseCareerSave(DB, buildPlainSave().dataBin);

const today = (id: number): Player | undefined =>
  buildPlayers(DB, SAVE).find((player) => player.id === id);
const atPeak = (id: number): Player | undefined =>
  buildPlayers(DB, SAVE, undefined, { afterSigning: false, atPeak: true }).find(
    (player) => player.id === id,
  );

const inputAt = (player: Player | undefined, contractYearsLeft: number, prestige: number) => ({
  positionCode: 29,
  overall: player?.overall ?? 0,
  overallIn5Years: player?.overallByAge[5] ?? 0,
  age: player?.age ?? 0,
  contractYearsLeft,
  internationalReputation: 4,
  playingStyle: 13,
  prestige,
});

/** The club 241's prestige: its league's 19 and its international 19. */
const CLUB_PRESTIGE = 38;

describe("a player at the peak in his last season", () => {
  it("has no price and no free-transfer wage factor", () => {
    const player = atPeak(10);
    expect(player?.retiring).toBe(true);
    expect(player).toMatchObject({ price: null, priceEuro: null, storedWage: false });
    const market = wageInEuro(inputAt(player, 0, CLUB_PRESTIGE), false);
    expect(player?.wageEuro).toBe(market);
    expect(player?.wage).toBe(roundPrice(market));
    expect(player?.wage).not.toBe(roundPrice(wageInEuro(inputAt(player, 0, CLUB_PRESTIGE), true)));
  });

  it("keeps the stored wage of the user's own squad, without a price", () => {
    const player = atPeak(11);
    expect(player).toMatchObject({
      price: null,
      priceEuro: null,
      wageEuro: 1234,
      wage: roundMoney(1234),
      storedWage: true,
    });
  });

  it("keeps the price 0 and the free-transfer wage of a free agent", () => {
    const player = atPeak(12);
    const prestige = 2 * Math.floor((player?.overall ?? 0) / 5);
    expect(player).toMatchObject({
      retiring: true,
      price: 0,
      wageEuro: wageInEuro(inputAt(player, 0, prestige), true),
    });
  });

  it("keeps today's result for a player really without a contract and for a loaned player", () => {
    const expired = today(3);
    const expiredMarket = wageInEuro(inputAt(expired, 0, CLUB_PRESTIGE), true);
    expect(expired).toMatchObject({
      price: 0,
      wageEuro: expiredMarket,
      wage: roundPrice(expiredMarket),
      storedWage: false,
    });
    const loaned = today(7);
    expect(atPeak(7)).toMatchObject({
      price: loaned?.price,
      wage: loaned?.wage,
      storedWage: loaned?.storedWage,
    });
    expect(loaned).toMatchObject({ price: null, wage: 1230, storedWage: true });
  });
});
