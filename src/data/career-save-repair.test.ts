import { describe, expect, it } from "vitest";
import {
  careerManager,
  careerStuckSeason,
  scanCareerSave,
  effectiveRows,
  parseCareerSave,
  repairCareerSave,
} from "./career-save.ts";
import { parseEaDb } from "./ea-db.ts";
import type { EaDb } from "./ea-db.ts";
import { parseParamSfo } from "./param-sfo.ts";
import { buildCareerSave, le32 } from "./test-support/synthetic-career-save.ts";
import type { ChunkSpec } from "./test-support/synthetic-career-save.ts";
import { buildEaDb } from "./test-support/synthetic-ea-db.ts";
import type { TableSpec } from "./test-support/synthetic-ea-db.ts";
import { buildParamSfo } from "./test-support/synthetic-save.ts";

const TEAM_ID = 1;
// 2009-07-25, game 7: the season starts in 2009 and ends in 2010.
const LAST_GAME_2009 = 0x9839807;

const bitRange = (name: string, lo: number, hi: number) => ({ name, lo, hi });

// team_id stored as team_id + 1 in 11 bits; the other manager fields are 0.
const MANAGER: TableSpec = {
  name: "team_manager",
  u32: ["last_game_number"],
  strings: ["firstname", "surname"],
  bits: [
    bitRange("team_id", -1, 2046),
    bitRange("currency", 0, 2),
    bitRange("prestige", 0, 10),
    bitRange("upgrade_fin", 0, 7),
  ],
  rows: [
    {
      u32: [LAST_GAME_2009],
      strings: ["Ann", "Kariera"],
      area: [0x00, 0x40, 0, 0],
    },
  ],
};

const LINK_BITS = [
  { name: "jerseynumber", lo: 1, hi: 99 },
  { name: "position", lo: 0, hi: 33 },
  { name: "yearcontractvalidtil", lo: 2005, hi: 2036 },
  { name: "transferdone", lo: 0, hi: 1 },
] as const;

/** The bit area of one teamplayerlinks row (7 + 6 + 5 + 1 bits, then 13 zero bits). */
const linkArea = (year: number, jersey = 1, position = 0): readonly number[] => {
  let bits = jersey - 1;
  bits = bits * 64 + position;
  bits = bits * 32 + (year - 2005);
  bits *= 2;
  const value = bits * 2 ** 13;
  return [24, 16, 8, 0].map((shift) => Math.floor(value / 2 ** shift) % 256);
};

interface LinkRow {
  readonly teamid: number;
  readonly playerid: number;
  readonly year: number;
}

interface LoanRow {
  readonly playerid: number;
  readonly oldteamid: number;
}

const LENT_OUT_LINK: LinkRow = { teamid: 9, playerid: 30, year: 2005 };
const LENT_OUT_LOAN: LoanRow = { playerid: 30, oldteamid: TEAM_ID };
const NO_RETIRING: ReadonlySet<number> = new Set();

const makeDb = (links: readonly LinkRow[], loans: readonly LoanRow[] = []): EaDb =>
  parseEaDb(
    buildEaDb([
      MANAGER,
      {
        name: "teamplayerlinks",
        u32: ["teamid", "playerid"],
        bits: [...LINK_BITS],
        recordSize: 12,
        rows: links.map((link) => ({
          u32: [link.teamid, link.playerid],
          area: linkArea(link.year, (link.playerid % 90) + 1, link.playerid % 34),
        })),
      },
      {
        name: "career_loaned_list",
        u32: ["playerid", "oldteamid"],
        rows: loans.map((loan) => ({ u32: [loan.playerid, loan.oldteamid], area: [] })),
      },
    ]),
  );

const userLink = (playerid: number, year: number): LinkRow => ({
  teamid: TEAM_ID,
  playerid,
  year,
});

const lentOutDb = (links: readonly LinkRow[]): EaDb =>
  makeDb([...links, LENT_OUT_LINK], [LENT_OUT_LOAN]);

const linksTable = (db: EaDb) => {
  const table = db.tables.get("teamplayerlinks");
  const index = [...db.tables.keys()].indexOf("teamplayerlinks");
  if (table === undefined || index < 0) throw new Error("missing teamplayerlinks");
  return { index, table };
};

const linkRecord = (row: LinkRow): readonly number[] => [
  ...le32(row.teamid),
  ...le32(row.playerid),
  ...linkArea(row.year, (row.playerid % 90) + 1, row.playerid % 34),
];

/** A save whose single chunk replaces `links` with `rows`, under the given fifa.db row bitmap. */
const saveWithLinks = (
  db: EaDb,
  rows: readonly LinkRow[],
  bitmap: readonly number[],
): Uint8Array => {
  const { index, table } = linksTable(db);
  const chunk: ChunkSpec = {
    index,
    directoryOffset: table.directoryOffset,
    rows: rows.length,
    records: rows.flatMap((row) => [...linkRecord(row)]),
    bitmap,
  };
  return buildCareerSave([chunk]);
};

const fullBitmap = (rows: number): readonly number[] => [(2 ** rows - 1) & 0xff];
const SFO = buildParamSfo([
  { key: "SAVEDATA_DIRECTORY", value: "TEST00001" },
  { key: "SAVEDATA_PARAMS", value: new Uint8Array([0x41, 0, 0, 0]) },
]);

const stuckOf = (db: EaDb, bytes: Uint8Array, retiring: ReadonlySet<number> = NO_RETIRING) =>
  careerStuckSeason(db, scanCareerSave(db, bytes), retiring);

const rejectsRepair = (
  db: EaDb,
  dataBin: Uint8Array,
  playerId: number,
  retiring: ReadonlySet<number> = NO_RETIRING,
): void => {
  expect(() => repairCareerSave(db, { dataBin, paramSfo: SFO }, playerId, retiring)).toThrow(
    /cannot be repaired/,
  );
};

describe("careerStuckSeason", () => {
  it("does not call a squad contract ending in R+1 stuck", () => {
    const db = lentOutDb([userLink(10, 2010)]);
    const bytes = buildCareerSave([]);
    expect(careerManager(db, parseCareerSave(db, bytes)).teamId).toBe(TEAM_ID);
    expect(stuckOf(db, bytes)).toBeNull();
  });

  it("reports a stuck squad without a patchable row as an empty list", () => {
    const db = lentOutDb([userLink(10, 2011)]);
    const bytes = buildCareerSave([]);
    expect(stuckOf(db, bytes)).toEqual({ playerIds: [] });
    rejectsRepair(db, bytes, 10);
  });

  it("does not call an empty squad stuck", () => {
    const db = makeDb([LENT_OUT_LINK], [LENT_OUT_LOAN]);
    const bytes = buildCareerSave([]);
    expect(stuckOf(db, bytes)).toBeNull();
  });

  it("ignores loaned players in both the stuck check and the candidates", () => {
    const links = [userLink(10, 2011), userLink(20, 2005)];
    const db = makeDb(links, [{ playerid: 20, oldteamid: 2 }]);
    const bytes = saveWithLinks(db, links, fullBitmap(2));
    expect(stuckOf(db, bytes)).toEqual({ playerIds: [10] });
    rejectsRepair(db, bytes, 20);
  });

  it("offers only squad rows in the save chunk, not fifa.db rows left by a partial bitmap", () => {
    const db = lentOutDb([userLink(10, 2011), userLink(20, 2011)]);
    const bytes = saveWithLinks(db, [userLink(10, 2012)], [0x01]);
    expect(stuckOf(db, bytes)).toEqual({ playerIds: [10] });
    rejectsRepair(db, bytes, 20);
  });

  it("reports null for a squad that is not stuck even when a row is patchable", () => {
    const db = lentOutDb([userLink(10, 2011)]);
    const bytes = saveWithLinks(db, [userLink(10, 2010)], fullBitmap(1));
    expect(stuckOf(db, bytes)).toBeNull();
    rejectsRepair(db, bytes, 10);
  });

  it("does not call a season stuck when nothing is lent out or in, nobody retires and no contract ends", () => {
    const db = makeDb([userLink(10, 2011)]);
    const bytes = buildCareerSave([]);
    expect(stuckOf(db, bytes)).toBeNull();
    // A player who retires at another club does not count.
    expect(stuckOf(db, bytes, new Set([99]))).toBeNull();
  });

  it("calls the season stuck when the user has lent a player out", () => {
    const db = lentOutDb([userLink(10, 2011)]);
    const bytes = buildCareerSave([]);
    expect(stuckOf(db, bytes)).toEqual({ playerIds: [] });
  });

  it("calls the season stuck when a user squad link is a player on loan", () => {
    const db = makeDb([userLink(10, 2011), userLink(20, 2005)], [{ playerid: 20, oldteamid: 2 }]);
    const bytes = buildCareerSave([]);
    expect(stuckOf(db, bytes)).toEqual({ playerIds: [] });
  });

  it("calls the season stuck when a squad player retires after it", () => {
    const db = makeDb([userLink(10, 2011), userLink(20, 2011)]);
    const bytes = buildCareerSave([]);
    expect(stuckOf(db, bytes, new Set([20]))).toEqual({ playerIds: [] });
  });

  it("does not call a loan between two other clubs stuck", () => {
    const db = makeDb([userLink(10, 2011), LENT_OUT_LINK], [{ playerid: 30, oldteamid: 2 }]);
    const bytes = buildCareerSave([]);
    expect(stuckOf(db, bytes)).toBeNull();
  });

  it("stays stuck when only a retiring player's contract ends and never offers him", () => {
    const links = [userLink(10, 2011), userLink(20, 2010)];
    const db = makeDb(links);
    const bytes = saveWithLinks(db, links, fullBitmap(2));
    const retiring = new Set([20]);
    expect(stuckOf(db, bytes, retiring)).toEqual({ playerIds: [10] });
    rejectsRepair(db, bytes, 20, retiring);
  });

  it("does not call a squad of only retiring players stuck", () => {
    const db = makeDb([userLink(10, 2011)]);
    const bytes = buildCareerSave([]);
    expect(stuckOf(db, bytes, new Set([10]))).toBeNull();
  });

  it("does not call a lent-out season stuck when a renewable contract ends with it", () => {
    const db = lentOutDb([userLink(10, 2010)]);
    const bytes = buildCareerSave([]);
    expect(stuckOf(db, bytes)).toBeNull();
  });
});

describe("repairCareerSave", () => {
  it("patches one row's contract to R+1 and clears only the SFO encryption flag", () => {
    const db = lentOutDb([userLink(10, 2011), userLink(20, 2011)]);
    const rows = [userLink(10, 2012), userLink(20, 2011)];
    const bytes = saveWithLinks(db, rows, fullBitmap(2));
    const originalBytes = bytes.slice();
    const originalSfo = SFO.slice();
    const before = effectiveRows(db, parseCareerSave(db, bytes), "teamplayerlinks");
    const repaired = repairCareerSave(db, { dataBin: bytes, paramSfo: SFO }, 10, NO_RETIRING);

    expect(bytes).toEqual(originalBytes);
    expect(SFO).toEqual(originalSfo);
    expect(repaired.dataBin).not.toBe(bytes);
    expect(repaired.dataBin).toHaveLength(bytes.length);
    const expected = before.map((row) =>
      row["playerid"] === 10 ? Object.assign({}, row, { yearcontractvalidtil: 2010 }) : row,
    );
    expect(effectiveRows(db, parseCareerSave(db, repaired.dataBin), "teamplayerlinks")).toEqual(
      expected,
    );

    // The chunk starts at byte 16: records at 36, the first record 12 bytes long.
    const recordStart = 36;
    const differing = [...bytes].flatMap((byte, index) =>
      byte === repaired.dataBin[index] ? [] : [index],
    );
    expect(differing.length).toBeGreaterThan(0);
    expect(differing.every((index) => index >= recordStart && index < recordStart + 12)).toBe(true);

    expect(repaired.paramSfo).not.toBe(SFO);
    expect(parseParamSfo(repaired.paramSfo).get("SAVEDATA_PARAMS")).toEqual(
      new Uint8Array([0, 0, 0, 0]),
    );
    const sfoDiffering = [...SFO].flatMap((byte, index) =>
      byte === repaired.paramSfo[index] ? [] : [index],
    );
    expect(sfoDiffering).toHaveLength(1);
    expect(repaired.paramSfo[sfoDiffering[0] ?? 0]).toBe(0);
    expect(parseParamSfo(repaired.paramSfo).get("SAVEDATA_DIRECTORY")).toBe("TEST00001");
  });

  it("rejects a player id that is not in the save chunk", () => {
    const db = lentOutDb([userLink(10, 2011), userLink(20, 2011)]);
    const rows = [userLink(10, 2012), userLink(20, 2011)];
    const bytes = saveWithLinks(db, rows, fullBitmap(2));
    expect(() => repairCareerSave(db, { dataBin: bytes, paramSfo: SFO }, 99, NO_RETIRING)).toThrow(
      /cannot be repaired/,
    );
  });
});
