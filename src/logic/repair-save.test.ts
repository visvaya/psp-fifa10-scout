import { hexToBytes } from "@noble/ciphers/utils.js";
import { describe, expect, it } from "vitest";
import { effectiveRows, parseCareerSave } from "../data/career-save.ts";
import { parseEaDb } from "../data/ea-db.ts";
import { parseParamSfo } from "../data/param-sfo.ts";
import { applyKeystream, computeSaveHash } from "../data/psp-save-crypto.ts";
import { buildCareerSave, le32 } from "../data/test-support/synthetic-career-save.ts";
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
import { STUCK_PLAYER_ID, stuckCareerSave, stuckDatabase } from "./test-support/stuck-save.ts";

const SAVE_KEY = hexToBytes("f0c7f22683e651c8cec54e343241504b");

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

const linkOf = (teamid: number, playerid: number, jerseynumber: number, year: number) => ({
  teamid,
  playerid,
  jerseynumber,
  yearcontractvalidtil: year,
  position: 33,
});

describe("a career save's stuck season", () => {
  it.each(["unencrypted", "encrypted"] as const)(
    "reports it and repairs a picked player from a %s save",
    async (kind) => {
      const dbBytes = stuckDatabase(2011);
      const save = stuckCareerSave(dbBytes, 2011);
      const plain = save.dataBin;
      const raw = kind === "encrypted" ? encryptedSave(plain) : save;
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
      expect(result.career?.stuckSeason).toEqual({ playerIds: [STUCK_PLAYER_ID] });
      expect(result.players.find((player) => player.id === STUCK_PLAYER_ID)?.retiring).toBe(false);
      expect(fromCareer).toBeTypeOf("function");
      if (fromCareer === undefined) throw new Error("no repair capability");
      const repaired = fromCareer(7);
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
          teamid: 10,
          playerid: 8,
          jerseynumber: 11,
          yearcontractvalidtil: 2005,
          position: 33,
        },
        {
          teamid: SCOUT_USER_TEAM_ID,
          playerid: STUCK_PLAYER_ID,
          jerseynumber: 9,
          yearcontractvalidtil: 2010,
          position: 33,
        },
      ]);
      expect(() => fromCareer?.(999)).toThrow(/cannot be repaired/);
    },
  );

  it("reports null when a squad contract ends in R+1", async () => {
    const dbBytes = stuckDatabase(2010);
    const plain = stuckCareerSave(dbBytes, 2010);
    const result = await loadScout(
      {
        game: gameOf(dbBytes),
        save: { dataBin: sourceOf(plain.dataBin), paramSfo: sourceOf(plain.paramSfo) },
      },
      () => undefined,
    );
    expect(result.career?.stuckSeason).toBeNull();
  });

  it("does not offer a squad player who retires after the season", async () => {
    const RETIRING_PLAYER_ID = 1000;
    const squadLinks = [
      linkOf(SCOUT_USER_TEAM_ID, STUCK_PLAYER_ID, 9, 2011),
      linkOf(SCOUT_USER_TEAM_ID, RETIRING_PLAYER_ID, 10, 2011),
    ];
    const dbBytes = buildScoutDb([
      table("teamplayerlinks", [...squadLinks, linkOf(10, 8, 11, 2005)]),
      table("career_loaned_list", [{ playerid: 8, oldteamid: SCOUT_USER_TEAM_ID }]),
    ]);
    const db = parseEaDb(dbBytes);
    const links = db.tables.get("teamplayerlinks");
    const index = [...db.tables.keys()].indexOf("teamplayerlinks");
    if (links === undefined || index < 0) throw new Error("missing teamplayerlinks");
    const dataBin = buildCareerSave([
      {
        index,
        directoryOffset: links.directoryOffset,
        rows: squadLinks.length,
        records: squadLinks.flatMap((row) =>
          [
            row.teamid,
            row.playerid,
            row.jerseynumber,
            row.yearcontractvalidtil,
            row.position,
          ].flatMap(le32),
        ),
        bitmap: [0x03],
      },
    ]);
    const save = { dataBin: sourceOf(dataBin), paramSfo: sourceOf(buildPlainSave().paramSfo) };
    let fromCareer: RepairSave | undefined;
    const result = await loadScout(
      { game: gameOf(dbBytes), save },
      () => undefined,
      (_build, repair) => {
        fromCareer = repair;
      },
    );
    expect(result.players.find((player) => player.id === RETIRING_PLAYER_ID)).toMatchObject({
      birthYear: 1975,
      retirementAge: 35,
      retiring: true,
    });
    expect(result.career?.stuckSeason).toEqual({ playerIds: [STUCK_PLAYER_ID] });
    if (fromCareer === undefined) throw new Error("no repair capability");
    const repair = fromCareer;
    expect(() => repair(RETIRING_PLAYER_ID)).toThrow(/cannot be repaired/);
  });
});
