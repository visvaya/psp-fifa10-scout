// A synthetic career save whose season end loops: the user's only squad player has a contract ending
// after the season, and the user has lent another player to a different club. Shared by the repair
// tests and scripts/write-synthetic-db.ts for the browser tests.
import { parseEaDb } from "../../data/ea-db.ts";
import { buildCareerSave, le32 } from "../../data/test-support/synthetic-career-save.ts";
import type { ChunkSpec } from "../../data/test-support/synthetic-career-save.ts";
import type { SaveFiles } from "../load-scout.ts";
import { table } from "./player-fixtures.ts";
import { buildPlainSave, buildScoutDb, SCOUT_USER_TEAM_ID } from "./scout-db.ts";

/** The squad player's id in the synthetic database (Paweł Brożek). */
export const STUCK_PLAYER_ID = 7;
/** The player the user's club has lent to another club in the synthetic database (Jan Wolny). */
const LOANED_OUT_PLAYER_ID = 8;
/** The other club the loaned player plays for in the synthetic database (Łódzki KS). */
const LOAN_CLUB_ID = 10;
/** The synthetic season ends in 2010; a contract ending later leaves the season stuck. */
const STUCK_CONTRACT_YEAR = 2011;

const linkRecord = (year: number): readonly number[] => [
  ...le32(SCOUT_USER_TEAM_ID),
  ...le32(STUCK_PLAYER_ID),
  ...le32(9),
  ...le32(year),
  ...le32(33),
];

const linkChunk = (dbBytes: Uint8Array, year: number): ChunkSpec => {
  const db = parseEaDb(dbBytes);
  const links = db.tables.get("teamplayerlinks");
  const index = [...db.tables.keys()].indexOf("teamplayerlinks");
  if (links === undefined || index < 0) throw new Error("missing teamplayerlinks");
  return {
    index,
    directoryOffset: links.directoryOffset,
    rows: 1,
    records: linkRecord(year),
    bitmap: [0x01],
  };
};

/**
 * The synthetic database with one squad player of the user's club, his contract ending in `year`, and
 * a player lent by the user's club and linked at another club.
 */
export const stuckDatabase = (year: number = STUCK_CONTRACT_YEAR): Uint8Array =>
  buildScoutDb([
    table("teamplayerlinks", [
      {
        teamid: SCOUT_USER_TEAM_ID,
        playerid: STUCK_PLAYER_ID,
        jerseynumber: 9,
        yearcontractvalidtil: year,
        position: 33,
      },
      {
        teamid: LOAN_CLUB_ID,
        playerid: LOANED_OUT_PLAYER_ID,
        jerseynumber: 11,
        yearcontractvalidtil: 2005,
        position: 33,
      },
    ]),
    table("career_loaned_list", [
      { playerid: LOANED_OUT_PLAYER_ID, oldteamid: SCOUT_USER_TEAM_ID },
    ]),
  ]);

/** A plain save for that database, storing the squad link with its contract ending in `year`. */
export const stuckCareerSave = (
  dbBytes: Uint8Array,
  year: number = STUCK_CONTRACT_YEAR,
): SaveFiles<Uint8Array> => ({
  dataBin: buildCareerSave([linkChunk(dbBytes, year)]),
  paramSfo: buildPlainSave().paramSfo,
});
