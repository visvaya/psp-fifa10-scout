import { afterEach, describe, expect, it, vi } from "vitest";
import { initialScoutState, scoutReducer } from "../logic/scout-state.ts";
import type { Preferences } from "../logic/scout-state.ts";
import { memoryBackend } from "../logic/scout-store.ts";
import {
  done,
  failed,
  gameFile,
  localeFiles,
  openSession,
  saveFiles,
  storedCareer,
} from "./test-support/session.ts";

vi.mock("./browser-store.ts");

const WORKER_FAILURE = { stage: "game", kind: "unexpected" } as const;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createSession", () => {
  // error: the worker fails to start or to run; messageerror: its reply cannot be read.
  it.each(["error", "messageerror"])("reports a worker's %s as a failed load", async (type) => {
    const { session, workers, actions } = await openSession();
    session.pickGame(gameFile());
    workers[0]?.dispatchEvent(new Event(type));
    expect(actions.at(-1)).toEqual({ type: "load-failed", requestId: 1, error: WORKER_FAILURE });
  });

  it("starts a new worker for the load after one failed", async () => {
    const { session, workers, posted, actions, reply } = await openSession();
    workers[0]?.dispatchEvent(new Event("error"));
    session.pickGame(gameFile());
    expect(workers).toHaveLength(2);
    expect(posted).toHaveLength(1);
    reply(done(1));
    expect(actions.at(-1)).toMatchObject({ type: "load-succeeded", requestId: 1 });
  });

  it("ignores a late error of a worker it has replaced", async () => {
    const { session, workers, actions } = await openSession();
    workers[0]?.dispatchEvent(new Event("error"));
    session.pickGame(gameFile());
    const count = actions.length;
    workers[0]?.dispatchEvent(new Event("error"));
    workers[0]?.dispatchEvent(new Event("messageerror"));
    expect(actions).toHaveLength(count);
    session.pickSave(saveFiles(1));
    expect(workers).toHaveLength(2);
  });

  it("does not load over and over while the worker keeps failing", async () => {
    const { session, workers, posted, actions } = await openSession(await storedCareer(1));
    workers[0]?.dispatchEvent(new Event("error"));
    session.pickSave(saveFiles(2));
    session.pickGame(gameFile());
    workers.at(-1)?.dispatchEvent(new Event("error"));
    expect(posted).toHaveLength(2);
    expect(actions.at(-1)).toMatchObject({ type: "load-failed", error: WORKER_FAILURE });
  });

  it("loads the game again with a corrected save after the save failed on the first load", async () => {
    const { session, posted, reply } = await openSession();
    const game = gameFile();
    session.pickSave(saveFiles(1));
    session.pickGame(game);
    reply(failed(1, "save"));
    session.pickSave(saveFiles(2));
    expect(posted).toHaveLength(2);
    expect(posted[1]?.game).toBe(game);
  });

  it("says that a save picked before any game waits for it, in place of an earlier error", async () => {
    const { session, actions } = await openSession();
    session.pickSave(saveFiles(1).slice(0, 1));
    expect(actions.reduce(scoutReducer, initialScoutState).error).toEqual({
      stage: "save",
      kind: "missing-file",
    });
    session.pickSave(saveFiles(1));
    const waiting = actions.reduce(scoutReducer, initialScoutState);
    expect(waiting.error).toBeNull();
    expect(waiting.unusedSave).toBe(true);
    session.forgetSave();
    expect(actions.reduce(scoutReducer, initialScoutState).unusedSave).toBe(false);
  });

  it("keeps the missing save message when the load ends without any save picked", async () => {
    const note = {
      playerId: 7,
      text: "notatka",
      name: "Player 7",
      changedAt: "2026-11-05T10:00:00.000Z",
    };
    const backend = memoryBackend();
    await backend.set("notes", { schemaVersion: 1, value: [note] });
    const { session, actions, reply } = await openSession(backend);
    session.pickGame(gameFile());
    session.pickSave(saveFiles(1).slice(0, 1));
    reply(done(1));
    const before = { ...initialScoutState, filters: { text: "a" }, notes: [note] };
    const state = actions.reduce(scoutReducer, before);
    expect(state.error).toEqual({ stage: "save", kind: "missing-file" });
    expect(state.filters).toEqual(before.filters);
    expect(state.notes).toEqual(before.notes);
    expect(state.gameName).toBe("game.iso");
  });

  it("keeps the missing save message when a load without the forgotten save ends", async () => {
    const { session, actions, reply } = await openSession(await storedCareer(1));
    reply(done(1));
    session.forgetSave();
    session.pickSave(saveFiles(2).slice(0, 1));
    reply(done(2));
    const state = actions.reduce(scoutReducer, initialScoutState);
    expect(state.loading).toBeNull();
    expect(state.error).toEqual({ stage: "save", kind: "missing-file" });
  });

  it("keeps the missing save message when a language is picked while a save waits for a game", async () => {
    const { session, actions } = await openSession();
    session.pickSave(saveFiles(1));
    session.pickSave(saveFiles(2).slice(0, 1));
    session.pickLocale(localeFiles());
    const state = actions.reduce(scoutReducer, initialScoutState);
    expect(state.unusedSave).toBe(true);
    expect(state.error).toEqual({ stage: "save", kind: "missing-file" });
  });
});

describe("the stored settings", () => {
  const DEFAULTS: Preferences = {
    filters: {},
    sort: initialScoutState.sort,
    showPotential: false,
  };

  // The app stores both as soon as it is ready, and again when a load changes nothing in them.
  it("stay as a newer version wrote them until there is a change to save", async () => {
    const backend = memoryBackend();
    const [preferences, languages] = [
      { schemaVersion: 99, value: "preferences" },
      { schemaVersion: 99, value: "languages" },
    ];
    await backend.set("preferences", preferences);
    await backend.set("languages", languages);
    const { session, stored } = await openSession(backend);
    for (let times = 0; times < 2; times += 1) {
      session.savePreferences({ ...DEFAULTS, filters: {} });
      session.saveLanguages({});
    }
    expect(await stored("preferences")).toEqual(preferences);
    expect(await stored("languages")).toEqual(languages);
    session.savePreferences({ ...DEFAULTS, showPotential: true });
    expect(await stored("preferences")).toMatchObject({ value: { showPotential: true } });
    session.savePreferences(DEFAULTS);
    expect(await stored("preferences")).toMatchObject({ value: { showPotential: false } });
  });
});

/** The profile after a transfer alone. */
const SIGNING = { afterSigning: true, atPeak: false } as const;

describe("the list after signing", () => {
  it("asks the worker for the shown load's list, whose reply ends no load", async () => {
    const { session, posted, signedAsked, actions, reply } = await openSession();
    session.pickGame(gameFile());
    reply(done(1));
    session.requestSigned(SIGNING);
    expect(signedAsked).toEqual([1]);
    expect(actions.at(-1)).toEqual({ type: "signed-requested", mode: SIGNING });
    reply({ type: "signed", requestId: 1, players: [], mode: SIGNING });
    expect(actions.at(-1)).toEqual({ type: "signed-built", players: [], mode: SIGNING });
    // The game stays the loaded one: a picked save loads it again.
    session.pickSave(saveFiles(1));
    expect(posted).toHaveLength(2);
  });

  it("names the load whose players show, not a later one that failed or was superseded", async () => {
    const { session, posted, signedAsked, reply } = await openSession();
    session.pickGame(gameFile());
    reply(done(1));
    session.pickSave(saveFiles(2));
    session.pickSave(saveFiles(3));
    expect(posted.map(({ shown }) => shown)).toEqual([0, 1, 1]);
    reply(done(2));
    reply(failed(3, "save"));
    session.requestSigned(SIGNING);
    expect(signedAsked).toEqual([1]);
  });

  it("keeps a superseded load's late failure from the state", async () => {
    const { session, actions, reply } = await openSession();
    session.pickGame(gameFile());
    session.pickGame(gameFile("other.iso"));
    reply(done(2));
    session.requestSigned(SIGNING);
    const count = actions.length;
    reply(failed(1, "game"));
    expect(actions).toHaveLength(count);
  });

  it("takes the shown players' list after signing while a newer load runs", async () => {
    const { session, actions, reply } = await openSession();
    session.pickGame(gameFile());
    reply(done(1));
    session.requestSigned(SIGNING);
    session.pickGame(gameFile("other.iso"));
    reply({ type: "signed", requestId: 1, players: [], mode: SIGNING });
    expect(actions.at(-1)).toEqual({ type: "signed-built", players: [], mode: SIGNING });
  });

  it("hears of a worker that fails while the list is awaited", async () => {
    const { session, workers, actions, reply } = await openSession();
    session.pickGame(gameFile());
    reply(done(1));
    session.requestSigned(SIGNING);
    workers[0]?.dispatchEvent(new Event("error"));
    expect(actions.at(-1)).toEqual({ type: "load-failed", requestId: 1, error: WORKER_FAILURE });
  });
});

describe("the repaired save", () => {
  it("asks the worker for the shown load when a player is picked, and posts nothing when cleared", async () => {
    const { session, repairsAsked, actions, reply } = await openSession();
    session.pickGame(gameFile());
    reply(done(1));
    session.requestRepair(7);
    expect(repairsAsked).toEqual([{ requestId: 1, playerId: 7 }]);
    expect(actions.at(-1)).toEqual({ type: "repair-requested", playerId: 7 });
    session.requestRepair(null);
    expect(repairsAsked).toHaveLength(1);
    expect(actions.at(-1)).toEqual({ type: "repair-requested", playerId: null });
  });
});
