import { describe, expect, it } from "vitest";
import {
  careerManager,
  careerStuckSeason,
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

const makeDb = (
  links: readonly LinkRow[],
  loaned: readonly number[] = [],
): { bytes: Uint8Array; db: EaDb } => {
  const bytes = buildEaDb([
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
      u32: ["playerid"],
      rows: loaned.map((playerid) => ({ u32: [playerid], area: [] })),
    },
  ]);
  return { bytes, db: parseEaDb(bytes) };
};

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

describe("careerStuckSeason", () => {
  it("does not call a squad contract ending in R+1 stuck", () => {
    const { db } = makeDb([{ teamid: TEAM_ID, playerid: 10, year: 2010 }]);
    const bytes = buildCareerSave([]);
    const save = parseCareerSave(db, bytes);
    expect(careerManager(db, save).teamId).toBe(TEAM_ID);
    expect(careerStuckSeason(db, save, bytes)).toBeNull();
  });

  it("reports a stuck squad without a patchable row as an empty list", () => {
    const { db } = makeDb([{ teamid: TEAM_ID, playerid: 10, year: 2011 }]);
    const bytes = buildCareerSave([]);
    const save = parseCareerSave(db, bytes);
    expect(careerStuckSeason(db, save, bytes)).toEqual({ playerIds: [] });
    expect(() => repairCareerSave(db, bytes, SFO, 10)).toThrow(/cannot be repaired/);
  });

  it("does not call an empty squad stuck", () => {
    const { db } = makeDb([]);
    const bytes = buildCareerSave([]);
    expect(careerStuckSeason(db, parseCareerSave(db, bytes), bytes)).toBeNull();
  });

  it("ignores loaned players in both the stuck check and the candidates", () => {
    const { db } = makeDb(
      [
        { teamid: TEAM_ID, playerid: 10, year: 2011 },
        { teamid: TEAM_ID, playerid: 20, year: 2005 },
      ],
      [20],
    );
    const rows = [
      { teamid: TEAM_ID, playerid: 10, year: 2011 },
      { teamid: TEAM_ID, playerid: 20, year: 2005 },
    ];
    const bytes = saveWithLinks(db, rows, fullBitmap(2));
    const save = parseCareerSave(db, bytes);
    expect(careerStuckSeason(db, save, bytes)).toEqual({ playerIds: [10] });
    expect(() => repairCareerSave(db, bytes, SFO, 20)).toThrow(/cannot be repaired/);
  });

  it("offers only squad rows in the save chunk, not fifa.db rows left by a partial bitmap", () => {
    const { db } = makeDb([
      { teamid: TEAM_ID, playerid: 10, year: 2011 },
      { teamid: TEAM_ID, playerid: 20, year: 2011 },
      { teamid: 9, playerid: 30, year: 2005 },
    ]);
    const bytes = saveWithLinks(db, [{ teamid: TEAM_ID, playerid: 10, year: 2012 }], [0x01]);
    const save = parseCareerSave(db, bytes);
    expect(careerStuckSeason(db, save, bytes)).toEqual({ playerIds: [10] });
    expect(() => repairCareerSave(db, bytes, SFO, 20)).toThrow(/cannot be repaired/);
  });

  it("reports null for a squad that is not stuck even when a row is patchable", () => {
    const { db } = makeDb([{ teamid: TEAM_ID, playerid: 10, year: 2011 }]);
    const bytes = saveWithLinks(db, [{ teamid: TEAM_ID, playerid: 10, year: 2010 }], fullBitmap(1));
    const save = parseCareerSave(db, bytes);
    expect(careerStuckSeason(db, save, bytes)).toBeNull();
    expect(() => repairCareerSave(db, bytes, SFO, 10)).toThrow(/cannot be repaired/);
  });
});

describe("repairCareerSave", () => {
  it("patches one row's contract to R+1 and clears only the SFO encryption flag", () => {
    const { db } = makeDb([
      { teamid: TEAM_ID, playerid: 10, year: 2011 },
      { teamid: TEAM_ID, playerid: 20, year: 2011 },
    ]);
    const rows = [
      { teamid: TEAM_ID, playerid: 10, year: 2012 },
      { teamid: TEAM_ID, playerid: 20, year: 2011 },
    ];
    const bytes = saveWithLinks(db, rows, fullBitmap(2));
    const originalBytes = bytes.slice();
    const originalSfo = SFO.slice();
    const save = parseCareerSave(db, bytes);
    const before = effectiveRows(db, save, "teamplayerlinks");
    const repaired = repairCareerSave(db, bytes, SFO, 10);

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
    const { db } = makeDb([
      { teamid: TEAM_ID, playerid: 10, year: 2011 },
      { teamid: TEAM_ID, playerid: 20, year: 2011 },
    ]);
    const bytes = saveWithLinks(
      db,
      [
        { teamid: TEAM_ID, playerid: 10, year: 2012 },
        { teamid: TEAM_ID, playerid: 20, year: 2011 },
      ],
      fullBitmap(2),
    );
    expect(() => repairCareerSave(db, bytes, SFO, 99)).toThrow(/cannot be repaired/);
  });
});
