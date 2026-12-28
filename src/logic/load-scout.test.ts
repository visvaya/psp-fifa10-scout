import { describe, expect, it, vi } from "vitest";
import { MAX_IDX_BYTES, MAX_LOC_BYTES, teamKey, textKey } from "../data/game-locale.ts";
import { MAX_SFO_BYTES } from "../data/param-sfo.ts";
import { MAX_DATA_BIN_BYTES } from "../data/read-save-data.ts";
import { buildLocale } from "../data/test-support/synthetic-locale.ts";
import { SaveFormatError } from "../data/save-format-error.ts";
import { buildIso } from "../data/test-support/synthetic-iso.ts";
import { buildParamSfo } from "../data/test-support/synthetic-save.ts";
import { classifyLoadError, loadScout, pickLocaleFiles, pickSaveFiles } from "./load-scout.ts";
import type { FileSource, LoadPhase } from "./load-scout.ts";
import type { Player } from "./players.ts";
import {
  buildPlainSave,
  buildScoutDb,
  buildScoutLocale,
  gameOf,
  SCOUT_USER_TEAM_ID,
  sourceOf,
} from "./test-support/scout-db.ts";
import { playerRow, table } from "./test-support/player-fixtures.ts";

/** A disc image with the two locales, and the full position names in its cgexport directory. */
const isoWithLocales = (names: ReturnType<typeof buildLocale>) => {
  const { loc, idx } = buildScoutLocale();
  const locale = "PSP_GAME/USRDIR/data/gui/locale";
  return buildIso([
    {
      path: "PSP_GAME/PARAM.SFO",
      bytes: buildParamSfo([{ key: "DISC_ID", value: "ULES01328" }]),
    },
    { path: "PSP_GAME/USRDIR/data/cmn/fifa.db", bytes: buildScoutDb() },
    { path: `${locale}/string.idx`, bytes: idx },
    { path: `${locale}/pol_pl.loc`, bytes: loc },
    { path: `${locale}/eng_us.loc`, bytes: loc },
    { path: `${locale}/cgexport/string.idx`, bytes: names.idx },
    { path: `${locale}/cgexport/pol_pl.loc`, bytes: names.loc },
  ]);
};

/** The full position names; the main directory's texts win over cgexport's. */
const fullNames = () =>
  buildLocale([
    [textKey(1592), "Bramkarz"],
    [teamKey(10, 0), "Inna nazwa"],
  ]);

describe("loadScout", () => {
  it("reads a bare fifa.db, reports the phases and returns the players and the database", async () => {
    const phases: LoadPhase[] = [];
    const db = buildScoutDb();
    const result = await loadScout({ game: gameOf(db) }, (phase) => phases.push(phase));
    expect(phases).toEqual(["game", "players"]);
    expect(result.players).toHaveLength(64);
    expect(result.myTeamId).toBeNull();
    expect(result.career).toBeNull();
    expect(result.gameDb).toEqual(db);
    expect(result.languages).toEqual({});
    expect(result.attachedLanguage).toBeNull();
    // The synthetic database's one flat curve, the game's fallback.
    expect([...result.curves.keys()]).toEqual([1]);
  });

  const POLISH = {
    teams: { 10: "ŁKS Łódź" },
    leagues: { 53: "Liga BBVA (Hiszpania)", 76: "Reszta Świata" },
    countries: { 37: "Polska", 52: "Argentyna" },
    positions: { 0: "BR" },
    positionNames: {},
  };

  it("reads every language of a disc image for the database's ids", async () => {
    const iso = isoWithLocales(fullNames());
    const result = await loadScout({ game: gameOf(iso) }, () => undefined);
    expect(result.languages).toEqual({
      eng_us: POLISH,
      pol_pl: { ...POLISH, positionNames: { 0: "Bramkarz" } },
    });
  });

  it("reads an attached language file with its index", async () => {
    const { loc, idx } = buildScoutLocale();
    const result = await loadScout(
      {
        game: gameOf(buildScoutDb()),
        locale: { code: "pol_pl", loc: sourceOf(loc), idx: sourceOf(idx) },
      },
      () => undefined,
    );
    expect(result.languages).toEqual({ pol_pl: POLISH });
    expect(result.attachedLanguage).toBe("pol_pl");
  });

  it("reads the disc image's languages and lays the attached language over them", async () => {
    const attached = buildLocale([[teamKey(10, 0), "Załączona"]]);
    const result = await loadScout(
      {
        game: gameOf(isoWithLocales(fullNames())),
        locale: { code: "pol_pl", loc: sourceOf(attached.loc), idx: sourceOf(attached.idx) },
      },
      () => undefined,
    );
    expect(result.languages).toEqual({
      eng_us: POLISH,
      pol_pl: {
        ...POLISH,
        teams: { 10: "Załączona" },
        positionNames: { 0: "Bramkarz" },
      },
    });
    expect(result.attachedLanguage).toBe("pol_pl");
  });

  it("tags a bad language file with its own stage", async () => {
    const { idx } = buildScoutLocale();
    const locale = { code: "pol_pl", loc: sourceOf(new Uint8Array(32)), idx: sourceOf(idx) };
    await expect(
      loadScout({ game: gameOf(buildScoutDb()), locale }, () => undefined),
    ).rejects.toEqual(expect.objectContaining({ error: { stage: "locale", kind: "wrong-file" } }));
  });

  it("applies a career save and names the user's team", async () => {
    const phases: LoadPhase[] = [];
    let signed: readonly Player[] | undefined;
    const { dataBin, paramSfo } = buildPlainSave();
    const result = await loadScout(
      {
        game: gameOf(buildScoutDb()),
        save: { dataBin: sourceOf(dataBin), paramSfo: sourceOf(paramSfo) },
      },
      (phase) => phases.push(phase),
      (build) => {
        signed = build({ afterSigning: true, atPeak: false });
      },
    );
    expect(phases).toEqual(["game", "save", "players"]);
    expect(result.myTeamId).toBe(SCOUT_USER_TEAM_ID);
    // The list after signing: the same players, some potentials up (the squad's, players.test.ts).
    const raised = (signed ?? []).filter((player) => {
      const before = result.players.find((candidate) => candidate.id === player.id);
      return before !== undefined && player.potential > before.potential;
    });
    expect(signed).toHaveLength(result.players.length);
    expect(raised.length).toBeGreaterThan(0);
    expect(result.career).toMatchObject({
      managerName: "Anna Kariera",
      clubName: "Wisła Kraków",
      lastGameDate: new Date(Date.UTC(2009, 7, 8)),
      currency: 0,
      offer: { prestige: 0, negotiator: 0, seasonEndYear: 2010 },
      // The starting eleven of the scout database's diamond.
      formationCodes: [0, 3, 4, 6, 7, 11, 16, 18, 23, 29, 31],
      formations: [[0, 3, 4, 6, 7, 11, 16, 18, 23, 29, 31]],
    });
  });

  it("names no club for a user's team without players, with nobody waiting for the signed list", async () => {
    const links = table("teamplayerlinks", [
      {
        teamid: 241,
        playerid: 158_023,
        jerseynumber: 10,
        yearcontractvalidtil: 2014,
        position: 33,
      },
    ]);
    const { dataBin, paramSfo } = buildPlainSave();
    const save = { dataBin: sourceOf(dataBin), paramSfo: sourceOf(paramSfo) };
    const result = await loadScout({ game: gameOf(buildScoutDb([links])), save }, () => undefined);
    expect(result.myTeamId).toBe(SCOUT_USER_TEAM_ID);
    expect(result.career?.clubName).toBeNull();
  });

  it("blames the game when its development curves cannot be read", async () => {
    const curves = table("curves", [{ id: 1 }]);
    await expect(
      loadScout({ game: gameOf(buildScoutDb([curves])) }, () => undefined),
    ).rejects.toEqual(expect.objectContaining({ error: { stage: "game", kind: "damaged" } }));
  });

  it("tags a failure with the file that caused it", async () => {
    await expect(loadScout({ game: gameOf(new Uint8Array(8)) }, () => undefined)).rejects.toEqual(
      expect.objectContaining({ error: { stage: "game", kind: "wrong-file" } }),
    );
    const bad = { dataBin: sourceOf(new Uint8Array(4)), paramSfo: sourceOf(new Uint8Array(4)) };
    await expect(
      loadScout({ game: gameOf(buildScoutDb()), save: bad }, () => undefined),
    ).rejects.toEqual(expect.objectContaining({ error: { stage: "save", kind: "wrong-file" } }));
  });

  it("blames the game when its ids cannot be read", async () => {
    const country = table("country", [{ countryname: "Poland" }]);
    await expect(
      loadScout({ game: gameOf(buildScoutDb([country])) }, () => undefined),
    ).rejects.toEqual(expect.objectContaining({ error: { stage: "game", kind: "damaged" } }));
  });

  it("blames the save when its tables break the players", async () => {
    // A career gain that is no number makes reading Brożek's attributes fail.
    const grown = table("career_players_grown_attributes", [
      { playerid: 7, potential_delta: 0, dribbling_delta: "x" },
    ]);
    const { dataBin, paramSfo } = buildPlainSave();
    const save = { dataBin: sourceOf(dataBin), paramSfo: sourceOf(paramSfo) };
    await expect(
      loadScout({ game: gameOf(buildScoutDb([grown])), save }, () => undefined),
    ).rejects.toEqual(expect.objectContaining({ error: { stage: "save", kind: "damaged" } }));
  });

  it("names the stage and kind in the failure and keeps the file error as its cause", async () => {
    const bare = buildScoutDb().subarray(0, 40);
    const failure: unknown = await loadScout({ game: gameOf(bare) }, () => undefined).catch(
      (error: unknown) => error,
    );
    expect(failure).toMatchObject({
      name: "LoadFailure",
      message: "Load failed at game: damaged",
      error: { stage: "game", kind: "damaged" },
    });
    expect(failure instanceof Error ? failure.cause : null).toMatchObject({
      name: "SaveFormatError",
      kind: "damaged",
    });
  });

  it("blames the game when its players cannot be read without a save", async () => {
    const players = table("players", [playerRow({ playerid: 7, dribbling: "x" })]);
    await expect(
      loadScout({ game: gameOf(buildScoutDb([players])) }, () => undefined),
    ).rejects.toEqual(expect.objectContaining({ error: { stage: "game", kind: "damaged" } }));
  });

  it("blames the game when a language of its disc image is broken", async () => {
    const { idx } = buildScoutLocale();
    const locale = "PSP_GAME/USRDIR/data/gui/locale";
    const iso = buildIso([
      {
        path: "PSP_GAME/PARAM.SFO",
        bytes: buildParamSfo([{ key: "DISC_ID", value: "ULES01328" }]),
      },
      { path: "PSP_GAME/USRDIR/data/cmn/fifa.db", bytes: buildScoutDb() },
      { path: `${locale}/string.idx`, bytes: idx },
      { path: `${locale}/pol_pl.loc`, bytes: new Uint8Array(32) },
    ]);
    await expect(loadScout({ game: gameOf(iso) }, () => undefined)).rejects.toEqual(
      expect.objectContaining({ error: { stage: "game", kind: "wrong-file" } }),
    );
  });

  it("blames the save when it has no user team", async () => {
    const noManager = { name: "team_manager", u32: ["team_id"], rows: [] };
    const { dataBin, paramSfo } = buildPlainSave();
    const save = { dataBin: sourceOf(dataBin), paramSfo: sourceOf(paramSfo) };
    await expect(
      loadScout({ game: gameOf(buildScoutDb([noManager])), save }, () => undefined),
    ).rejects.toEqual(expect.objectContaining({ error: { stage: "save", kind: "not-career" } }));
  });
});

/** A file one byte over `maxBytes` whose contents are never read. */
const oversized = (maxBytes: number) => {
  const read = vi.fn<FileSource["bytes"]>(() => Promise.resolve(new Uint8Array(maxBytes + 1)));
  return { file: { size: maxBytes + 1, bytes: read }, read };
};

describe("loadScout size caps", () => {
  it.each([
    ["DATA.BIN", "dataBin", MAX_DATA_BIN_BYTES],
    ["PARAM.SFO", "paramSfo", MAX_SFO_BYTES],
  ] as const)("rejects a %s over its cap without reading it", async (_name, key, maxBytes) => {
    const { file, read } = oversized(maxBytes);
    const plain = buildPlainSave();
    const save = {
      dataBin: sourceOf(plain.dataBin),
      paramSfo: sourceOf(plain.paramSfo),
      [key]: file,
    };
    await expect(
      loadScout({ game: gameOf(buildScoutDb()), save }, () => undefined),
    ).rejects.toEqual(expect.objectContaining({ error: { stage: "save", kind: "wrong-file" } }));
    expect(read).not.toHaveBeenCalled();
  });

  it.each([
    ["loc", MAX_LOC_BYTES],
    ["idx", MAX_IDX_BYTES],
  ] as const)("rejects an attached .%s over its cap without reading it", async (key, maxBytes) => {
    const { file, read } = oversized(maxBytes);
    const { loc, idx } = buildScoutLocale();
    const locale = { code: "pol_pl", loc: sourceOf(loc), idx: sourceOf(idx), [key]: file };
    await expect(
      loadScout({ game: gameOf(buildScoutDb()), locale }, () => undefined),
    ).rejects.toEqual(expect.objectContaining({ error: { stage: "locale", kind: "wrong-file" } }));
    expect(read).not.toHaveBeenCalled();
  });

  it("reads a file exactly at its cap", async () => {
    const { loc, idx } = buildScoutLocale();
    const atCap = { size: MAX_LOC_BYTES, bytes: () => Promise.resolve(loc.slice()) };
    const locale = { code: "pol_pl", loc: atCap, idx: sourceOf(idx) };
    const result = await loadScout({ game: gameOf(buildScoutDb()), locale }, () => undefined);
    expect(Object.keys(result.languages)).toEqual(["pol_pl"]);
  });
});

describe("classifyLoadError", () => {
  it.each(["wrong-game", "wrong-file", "not-career", "damaged"] as const)(
    "takes the kind %s from the file error",
    (kind) => {
      expect(classifyLoadError("save", new SaveFormatError("x", kind))).toEqual({
        stage: "save",
        kind,
      });
    },
  );

  it("calls a file error without a kind damaged", () => {
    expect(classifyLoadError("game", new SaveFormatError("x"))).toEqual({
      stage: "game",
      kind: "damaged",
    });
  });

  it("calls anything else unexpected", () => {
    expect(classifyLoadError("game", new TypeError("x"))).toEqual({
      stage: "game",
      kind: "unexpected",
    });
  });
});

const file = (name: string) => ({ name });

describe("pickSaveFiles", () => {
  it("finds DATA.BIN and PARAM.SFO by name, ignoring case", () => {
    const files = [file("param.sfo"), file("ICON0.PNG"), file("Data.bin")];
    expect(pickSaveFiles(files)).toEqual({ dataBin: files[2], paramSfo: files[0] });
  });

  it("returns null when one of them is missing", () => {
    expect(pickSaveFiles([file("DATA.BIN")])).toBeNull();
    expect(pickSaveFiles([file("PARAM.SFO")])).toBeNull();
  });
});

describe("pickLocaleFiles", () => {
  it("finds a .loc and string.idx and takes the language code from the file name", () => {
    const files = [file("string.IDX"), file("POL_PL.loc"), file("notes.txt")];
    expect(pickLocaleFiles(files)).toEqual({ code: "pol_pl", loc: files[1], idx: files[0] });
  });

  it("returns null when one of them is missing", () => {
    expect(pickLocaleFiles([file("pol_pl.loc")])).toBeNull();
    expect(pickLocaleFiles([file("string.idx")])).toBeNull();
  });

  it("returns null when more than one .loc file is picked", () => {
    const files = [file("string.idx"), file("pol_pl.loc"), file("eng_us.loc")];
    expect(pickLocaleFiles(files)).toBeNull();
  });
});
