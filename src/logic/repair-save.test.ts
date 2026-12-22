import { hexToBytes } from "@noble/ciphers/utils.js";
import { describe, expect, it } from "vitest";
import { effectiveRows, parseCareerSave } from "../data/career-save.ts";
import { parseEaDb } from "../data/ea-db.ts";
import { parseParamSfo } from "../data/param-sfo.ts";
import { applyKeystream, computeSaveHash } from "../data/psp-save-crypto.ts";
import { buildCareerSave, le32 } from "../data/test-support/synthetic-career-save.ts";
import type { ChunkSpec } from "../data/test-support/synthetic-career-save.ts";
import {
  buildFileList,
  buildParamSfo,
  syntheticBytes,
} from "../data/test-support/synthetic-save.ts";
import { loadScout } from "./load-scout.ts";
import type { RepairSave } from "./load-scout.ts";
import { table } from "./test-support/player-fixtures.ts";
import {
  buildPlainSave,
  buildScoutDb,
  gameOf,
  SCOUT_USER_TEAM_ID,
  sourceOf,
} from "./test-support/scout-db.ts";

const SAVE_KEY = hexToBytes("f0c7f22683e651c8cec54e343241504b");

const linksDb = (year: number): Uint8Array =>
  buildScoutDb([
    table("teamplayerlinks", [
      {
        teamid: SCOUT_USER_TEAM_ID,
        playerid: 7,
        jerseynumber: 9,
        yearcontractvalidtil: year,
        position: 33,
      },
    ]),
  ]);

const linkRecord = (year: number): readonly number[] => [
  ...le32(SCOUT_USER_TEAM_ID),
  ...le32(7),
  ...le32(9),
  ...le32(year),
  ...le32(33),
];

const linkChunk = (
  dbBytes: Uint8Array,
  rows: readonly { readonly year: number }[],
  bitmap: readonly number[],
): ChunkSpec => {
  const db = parseEaDb(dbBytes);
  const links = db.tables.get("teamplayerlinks");
  const index = [...db.tables.keys()].indexOf("teamplayerlinks");
  if (links === undefined || index < 0) throw new Error("missing teamplayerlinks");
  return {
    index,
    directoryOffset: links.directoryOffset,
    rows: rows.length,
    records: rows.flatMap((row) => [...linkRecord(row.year)]),
    bitmap,
  };
};

const plainSave = (dbBytes: Uint8Array, year: number): Uint8Array =>
  buildCareerSave([linkChunk(dbBytes, [{ year }], [0x01])]);

const padded = (bytes: Uint8Array): Uint8Array => {
  const out = new Uint8Array(Math.ceil(bytes.length / 16) * 16);
  out.set(bytes);
  return out;
};

const encryptedSave = (plain: Uint8Array) => {
  const body = padded(plain);
  const header = syntheticBytes(16, 9);
  const dataBin = new Uint8Array(16 + body.length);
  dataBin.set(header);
  dataBin.set(applyKeystream(header, body, SAVE_KEY), 16);
  const params = new Uint8Array(128);
  params[0] = 0x41;
  const paramSfo = buildParamSfo([
    {
      key: "SAVEDATA_FILE_LIST",
      value: buildFileList("DATA.BIN", computeSaveHash(dataBin, SAVE_KEY)),
    },
    { key: "SAVEDATA_PARAMS", value: params },
  ]);
  return { dataBin, paramSfo };
};

const paramsFlag = (bytes: Uint8Array): number | undefined => {
  const params = parseParamSfo(bytes).get("SAVEDATA_PARAMS");
  return params instanceof Uint8Array ? params[0] : undefined;
};

describe("a career save's stuck season", () => {
  it.each(["unencrypted", "encrypted"] as const)(
    "reports it and repairs a picked player from a %s save",
    async (kind) => {
      const dbBytes = linksDb(2011);
      const plain = plainSave(dbBytes, 2011);
      const raw =
        kind === "encrypted"
          ? encryptedSave(plain)
          : {
              dataBin: plain,
              paramSfo: buildPlainSave().paramSfo,
            };
      const original = raw.dataBin.slice();
      let fromCareer: RepairSave | undefined;
      const result = await loadScout(
        {
          game: gameOf(dbBytes),
          save: { dataBin: sourceOf(raw.dataBin), paramSfo: sourceOf(raw.paramSfo) },
        },
        () => undefined,
        (_build, repair) => {
          fromCareer = repair;
        },
      );
      expect(result.career?.stuckSeason).toEqual({ playerIds: [7] });
      expect(fromCareer).toBeTypeOf("function");
      if (fromCareer === undefined) throw new Error("no repair capability");
      const repaired = fromCareer(7);
      if (repaired === null) throw new Error("repair failed");
      expect(raw.dataBin).toEqual(original);
      expect(paramsFlag(raw.paramSfo)).toBe(kind === "encrypted" ? 0x41 : 0);
      expect(paramsFlag(repaired.paramSfo)).toBe(0);
      expect(repaired.paramSfo).not.toBe(raw.paramSfo);
      const patchedLength = kind === "encrypted" ? padded(plain).length : plain.length;
      expect(repaired.dataBin).toHaveLength(patchedLength);
      const db = parseEaDb(dbBytes);
      const rows = effectiveRows(db, parseCareerSave(db, repaired.dataBin), "teamplayerlinks");
      expect(rows).toEqual([
        {
          teamid: SCOUT_USER_TEAM_ID,
          playerid: 7,
          jerseynumber: 9,
          yearcontractvalidtil: 2010,
          position: 33,
        },
      ]);
      expect(() => fromCareer?.(999)).toThrow(/cannot be repaired/);
    },
  );

  it("reports null when a squad contract ends in R+1", async () => {
    const dbBytes = linksDb(2010);
    const plain = plainSave(dbBytes, 2010);
    const result = await loadScout(
      {
        game: gameOf(dbBytes),
        save: { dataBin: sourceOf(plain), paramSfo: sourceOf(buildPlainSave().paramSfo) },
      },
      () => undefined,
    );
    expect(result.career?.stuckSeason).toBeNull();
  });
});
