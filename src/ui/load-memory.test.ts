// What the session remembers of the picked files, seen through its loads and its store.
import { afterEach, describe, expect, it, vi } from "vitest";
import { initialScoutState, scoutReducer } from "../logic/scout-state.ts";
import { downloadSaveFile } from "./download-save.ts";
import {
  done,
  failed,
  gameFile,
  graphics,
  localeFiles,
  openSession,
  saveByte,
  savedCareer,
  saveFiles,
  storedCareer,
} from "./test-support/session.ts";

vi.mock("./browser-store.ts");
vi.mock(import("./download-save.ts"), async (original) => ({
  ...(await original()),
  downloadSaveFile: vi.fn<typeof downloadSaveFile>(),
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

/** A session that shows the stored game and its career, save 1, loaded by load 1. */
const openCareer = async () => {
  const opened = await openSession(await storedCareer(1));
  opened.reply(done(1));
  opened.reply(graphics(1, null));
  return opened;
};

/** The byte of the save the download button hands back, null for none. */
const downloaded = async ({ session }: Awaited<ReturnType<typeof openSession>>) => {
  session.downloadSave("DATA.BIN");
  const save = vi.mocked(downloadSaveFile).mock.lastCall?.[0] ?? null;
  return saveByte(save === null ? {} : { save });
};

const repairedReply = (requestId: number) =>
  ({
    type: "repaired",
    requestId,
    playerId: 7,
    save: { dataBin: Uint8Array.of(requestId), paramSfo: Uint8Array.of(7) },
  }) as const;

describe("the career save", () => {
  it("offers for download the save in use, not one still loading, and none once forgotten", async () => {
    const opened = await openCareer();
    opened.session.pickSave(saveFiles(2));
    expect(await downloaded(opened)).toBe(1);
    opened.reply(done(2));
    expect(await downloaded(opened)).toBe(2);
    opened.session.forgetSave();
    expect(await downloaded(opened)).toBeNull();
  });

  it("is stored once the latest load succeeds, also when a newer load took over its own", async () => {
    const { session, reply, stored } = await openSession();
    session.pickGame(gameFile());
    reply(done(1));
    session.pickSave(saveFiles(1));
    session.pickGame(gameFile("other.iso"));
    reply(done(2));
    expect(await stored("careerSave")).toBeUndefined();
    reply(done(3));
    expect(await stored("careerSave")).toEqual(savedCareer(1));
  });

  it("does not come back once forgotten, from a load still running or a write under way", async () => {
    const running = await openCareer();
    running.session.pickSave(saveFiles(2));
    running.session.forgetSave();
    running.reply(done(2));
    running.reply(done(3));
    expect(running.posted.at(-1)?.save).toBeUndefined();
    expect(await running.stored("careerSave")).toEqual({ schemaVersion: 1, value: null });
    const writing = await openCareer();
    writing.session.pickSave(saveFiles(2));
    writing.reply(done(2));
    writing.session.forgetSave();
    expect(await writing.stored("careerSave")).toEqual({ schemaVersion: 1, value: null });
  });

  it("picked for a game that fails waits for the next game, never for the shown one", async () => {
    const { session, posted, reply, stored } = await openCareer();
    session.pickGame(gameFile("other.iso"));
    session.pickSave(saveFiles(2));
    reply(failed(3, "game"));
    // The game shown has its own save: nothing loads, and nothing replaces that save in the store.
    expect(posted).toHaveLength(3);
    session.pickLocale(localeFiles());
    expect(await saveByte(posted.at(-1))).toBe(1);
    reply(done(4));
    expect(await stored("careerSave")).toEqual(savedCareer(1));
    session.pickGame(gameFile("third.iso"));
    expect(await saveByte(posted.at(-1))).toBe(2);
  });

  it("picked for a game that fails gives way to a save picked after it", async () => {
    const { session, posted, reply } = await openCareer();
    session.pickGame(gameFile("other.iso"));
    session.pickSave(saveFiles(2));
    reply(failed(3, "game"));
    session.pickSave(saveFiles(3));
    reply(failed(4, "save"));
    session.pickGame(gameFile("third.iso"));
    expect(await saveByte(posted.at(-1))).toBe(1);
  });

  it("falls back to the stored one when a newly picked one fails", async () => {
    const { session, posted, reply, stored } = await openCareer();
    session.pickSave(saveFiles(2));
    reply(failed(2, "save"));
    expect(await stored("careerSave")).toEqual(savedCareer(1));
    session.pickLocale(localeFiles());
    expect(await saveByte(posted.at(-1))).toBe(1);
  });

  it("stays stored when another game refuses it: that game loads without it and says why", async () => {
    const opened = await openCareer();
    const { session, posted, actions, reply, stored } = opened;
    const other = gameFile("other.iso");
    session.pickGame(other);
    expect(await saveByte(posted.at(-1))).toBe(1);
    reply(failed(2, "save"));
    expect(posted).toHaveLength(3);
    expect(posted.at(-1)?.game).toBe(other);
    expect(posted.at(-1)?.save).toBeUndefined();
    reply(done(3));
    // Refused by the game, not damaged: it loaded before.
    const refused = { error: { stage: "save", kind: "save-mismatch" }, unusedSave: true };
    expect(actions.reduce(scoutReducer, initialScoutState)).toMatchObject(refused);
    expect(await stored("careerSave")).toEqual(savedCareer(1));
    expect(await downloaded(opened)).toBeNull();
    // The game that fits it, picked again, loads with it.
    session.pickGame(gameFile());
    expect(await saveByte(posted.at(-1))).toBe(1);
  });

  it("refused by a game is not tried on it again once a newly picked one fails too", async () => {
    const { session, posted, reply } = await openCareer();
    const other = gameFile("other.iso");
    session.pickGame(other);
    reply(failed(2, "save"));
    session.pickSave(saveFiles(2));
    reply(failed(4, "save"));
    // The game waits for a corrected save; whatever loads it next goes without the refused one.
    expect(posted).toHaveLength(4);
    session.pickLocale(localeFiles());
    expect(posted.at(-1)?.game).toBe(other);
    expect(posted.at(-1)?.save).toBeUndefined();
  });

  it("stays stored when the start fails on it: the game loads without it and says why", async () => {
    const { posted, actions, reply, stored } = await openSession(await storedCareer(1));
    reply(failed(1, "save"));
    expect(posted).toHaveLength(2);
    expect(posted[1]?.save).toBeUndefined();
    expect(posted[1]?.game).toBe(posted[0]?.game);
    reply(done(2));
    // The files screen, not the list of a silent start, which would hide the message.
    expect(actions.reduce(scoutReducer, initialScoutState)).toMatchObject({
      view: "start",
      gameName: "stored.iso",
      error: { stage: "save", kind: "save-mismatch" },
      unusedSave: true,
    });
    expect(await stored("careerSave")).toEqual(savedCareer(1));
  });

  it.each([
    ["wrong-file", "save-mismatch"],
    ["unexpected", "unexpected"],
  ] as const)("stored and failing the start as %s is reported as %s", async (kind, reported) => {
    const { actions, reply } = await openSession(await storedCareer(1));
    reply(failed(1, "save", kind));
    reply(done(2));
    expect(actions.reduce(scoutReducer, initialScoutState).error).toEqual({
      stage: "save",
      kind: reported,
    });
  });
});

describe("the language file", () => {
  it("is carried over to the load that takes over its own", async () => {
    const { session, posted, reply } = await openCareer();
    session.pickLocale(localeFiles());
    session.pickSave(saveFiles(2));
    expect(posted.at(-1)?.locale?.code).toBe("de");
    session.forgetSave();
    expect(posted.at(-1)?.locale?.code).toBe("de");
    session.pickGame(gameFile("other.iso"));
    expect(posted.at(-1)?.locale?.code).toBe("de");
    reply(done(5));
    session.pickSave(saveFiles(3));
    expect(posted.at(-1)?.locale).toBeUndefined();
  });

  it("that fails leaves the game and the save picked with it, which load without it", async () => {
    const { session, posted, actions, reply } = await openCareer();
    const other = gameFile("other.iso");
    session.pickGame(other);
    session.pickSave(saveFiles(2));
    session.pickLocale(localeFiles());
    reply(failed(4, "locale"));
    expect(posted).toHaveLength(5);
    expect(posted.at(-1)?.game).toBe(other);
    expect(await saveByte(posted.at(-1))).toBe(2);
    expect(posted.at(-1)?.locale).toBeUndefined();
    expect(actions.at(-1)).toMatchObject({
      type: "load-started",
      error: { stage: "locale", kind: "damaged" },
    });
  });

  it("loads without a save that fails, when no game waits for a corrected one", async () => {
    const { session, posted, actions, reply } = await openCareer();
    session.pickLocale(localeFiles());
    session.pickSave(saveFiles(2));
    reply(failed(3, "save"));
    expect(posted).toHaveLength(4);
    expect(posted.at(-1)?.locale?.code).toBe("de");
    expect(await saveByte(posted.at(-1))).toBe(1);
    reply(done(4));
    expect(actions.reduce(scoutReducer, initialScoutState).error).toEqual({
      stage: "save",
      kind: "damaged",
    });
  });

  it("that fails alone starts no further load", async () => {
    const { session, posted, actions, reply } = await openCareer();
    session.pickLocale(localeFiles());
    reply(failed(2, "locale"));
    expect(posted).toHaveLength(2);
    expect(actions.at(-1)).toMatchObject({ type: "load-failed", requestId: 2 });
  });

  it("still loads, with the shown game, when another game picked after it fails", async () => {
    const { session, posted, reply } = await openCareer();
    session.pickLocale(localeFiles());
    session.pickGame(gameFile("other.iso"));
    reply(failed(3, "game"));
    expect(posted).toHaveLength(4);
    expect(posted.at(-1)?.locale?.code).toBe("de");
    expect(await saveByte(posted.at(-1))).toBe(1);
  });
});

describe("the game", () => {
  it("that failed itself is not loaded again", async () => {
    const { session, posted, reply } = await openSession();
    session.pickGame(gameFile());
    reply(failed(1, "game"));
    session.pickLocale(localeFiles());
    expect(posted).toHaveLength(1);
  });

  it("loads the shown game again without its save when the loading game fails after the save is removed", async () => {
    const { session, posted, actions, reply } = await openCareer();
    session.pickGame(gameFile("other.iso"));
    session.forgetSave();
    reply(failed(3, "game"));
    expect(posted).toHaveLength(4);
    expect(new Uint8Array((await posted.at(-1)?.game.arrayBuffer()) ?? new ArrayBuffer(0))).toEqual(
      Uint8Array.of(9),
    );
    expect(posted.at(-1)?.save).toBeUndefined();
    reply(done(4));
    const state = actions.reduce(scoutReducer, initialScoutState);
    expect(state.loading).toBeNull();
  });

  it("of a superseded load is neither stored nor loaded again", async () => {
    const { session, posted, reply, stored } = await openSession();
    session.pickGame(gameFile("a.iso"));
    session.pickGame(gameFile("b.iso"));
    reply(done(2));
    reply(done(1));
    reply(graphics(2, null));
    expect(await stored("gameDb")).toMatchObject({ value: { name: "b.iso" } });
    session.pickSave(saveFiles(1));
    // From the fifa.db the load read, not from the picked file.
    expect(await posted.at(-1)?.game.arrayBuffer()).toEqual(Uint8Array.of(9).buffer);
  });

  it("is read from the picked file until its graphics arrive, so a file picked meanwhile keeps them", async () => {
    const { session, posted, reply } = await openSession();
    const iso = gameFile();
    session.pickGame(iso);
    reply(done(1));
    session.pickSave(saveFiles(1));
    expect(posted.at(-1)?.game).toBe(iso);
    reply(failed(2, "save"));
    session.pickLocale(localeFiles());
    expect(posted.at(-1)?.game).toBe(iso);
    reply(failed(3, "locale"));
    session.pickSave(saveFiles(2));
    expect(posted.at(-1)?.game).toBe(iso);
  });

  it("stores and shows the graphics of the shown game only, also after a later load failed", async () => {
    const { session, actions, reply, stored } = await openSession();
    session.pickGame(gameFile("a.iso"));
    session.pickGame(gameFile("b.iso"));
    reply(done(2));
    reply(graphics(1, 1));
    expect(await stored("graphics")).toBeUndefined();
    session.pickSave(saveFiles(1));
    reply(failed(3, "save"));
    reply(graphics(2, 2));
    expect(actions.at(-1)).toMatchObject({ type: "graphics-loaded" });
    expect(await stored("graphics")).toMatchObject({ value: { bytes: Uint8Array.of(2) } });
    session.pickGame(gameFile("fifa.db"));
    reply(done(4));
    reply(graphics(4, null));
    expect(await stored("graphics")).toMatchObject({ value: { bytes: Uint8Array.of(2) } });
  });

  it("drops a repaired save of a career no longer shown", async () => {
    const { session, actions, reply } = await openSession();
    session.pickGame(gameFile());
    reply(done(1));
    session.pickSave(saveFiles(2));
    reply(done(2));
    session.requestRepair(7);
    reply(repairedReply(1));
    expect(actions.reduce(scoutReducer, initialScoutState).repair).toEqual({
      playerId: 7,
      status: "building",
    });
    reply(repairedReply(2));
    expect(actions.reduce(scoutReducer, initialScoutState).repair).toEqual({
      playerId: 7,
      status: "ready",
      save: { dataBin: Uint8Array.of(2), paramSfo: Uint8Array.of(7) },
    });
  });
});
