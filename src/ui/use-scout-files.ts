// The effects at the edge of the reducer: the parsing worker, the local store and the files the
// user picked. The stored fifa.db and career save load on start, so each is picked once.
import { useEffect, useState } from "react";
import type { Dispatch } from "react";
import type { GameLanguages } from "../logic/game-names.ts";
import { pickLocaleFiles, pickSaveFiles } from "../logic/load-scout.ts";
import type {
  LoadError,
  LoadRequest,
  SaveFiles,
  WorkerMessage,
  WorkerRequest,
} from "../logic/load-scout.ts";
import { actionOf } from "../logic/worker-action.ts";
import type { ProfileMode } from "../logic/player-rating.ts";
import type { Preferences, ScoutAction } from "../logic/scout-state.ts";
import type { PlayerNote } from "../logic/player-notes.ts";
import type { WatchEntry } from "../logic/watchlist.ts";
import { openScoutStore } from "../logic/scout-store.ts";
import type { ScoutStore, StoredScout } from "../logic/scout-store.ts";
import { detectBackend } from "./browser-store.ts";
import { blobs, downloadSaveFile } from "./download-save.ts";
import type { SaveFileName } from "./download-save.ts";
import {
  graphicsRead,
  holdsUnusedSave,
  loadEnded,
  nextLoad,
  NO_FILES,
  pickedName,
  withGame,
  withLocale,
  withoutSave,
  withSave,
} from "./load-memory.ts";
import type { LoadEnd, LoadStarted, SessionFiles } from "./load-memory.ts";

const bytes = async ({ dataBin, paramSfo }: SaveFiles<Blob>): Promise<SaveFiles<Uint8Array>> => ({
  dataBin: new Uint8Array(await dataBin.arrayBuffer()),
  paramSfo: new Uint8Array(await paramSfo.arrayBuffer()),
});

/** Opens the browser's backend and the store over it; either failing is reported to onFailed. */
const openStore = async (onFailed: () => void) =>
  openScoutStore(await detectBackend(onFailed), onFailed);

type StoreRun = (opened: ScoutStore) => Promise<void>;

const restore = (dispatch: Dispatch<ScoutAction>, stored: StoredScout) => {
  dispatch({ type: "languages-restored", languages: stored.languages });
  dispatch({ type: "watchlist-restored", watchlist: stored.watchlist });
  dispatch({ type: "notes-restored", notes: stored.notes });
  dispatch({ type: "graphics-loaded", graphics: stored.graphics });
  if (stored.preferences !== null) {
    dispatch({ type: "preferences-restored", preferences: stored.preferences });
  }
};

/**
 * Passes on only a value that differs from the one before it; the first is what the store restored. So
 * a record the app cannot read (of a newer version) stays as it is until there is something to save.
 */
const onlyChanges = <T>(save: (value: T) => void) => {
  let last: string | null = null;
  return (value: T) => {
    const text = JSON.stringify(value);
    if (last !== null && text !== last) save(value);
    last = text;
  };
};

/** What the app keeps in the store besides the game and the career save; each waits for the store. */
const storeSaves = (withStore: (run: StoreRun) => void) => ({
  savePreferences: onlyChanges((preferences: Preferences) =>
    withStore(async (opened) => opened.savePreferences(preferences)),
  ),
  saveLanguages: onlyChanges((languages: GameLanguages) =>
    withStore(async (opened) => opened.saveLanguages(languages)),
  ),
  saveWatchlist: (watchlist: readonly WatchEntry[]) =>
    withStore(async (opened) => opened.saveWatchlist(watchlist)),
  saveNotes: (notes: readonly PlayerNote[]) => withStore(async (opened) => opened.saveNotes(notes)),
});

/** How a worker that cannot start, run or reply fails the latest load. */
const WORKER_ERROR: LoadError = { stage: "game", kind: "unexpected" };

/**
 * The parsing worker. error: its script did not load or run (it catches every failure of a load), so it
 * is dropped and the next request starts a new one; messageerror: one reply could not be read, and the
 * worker still runs.
 */
const parsingWorker = (onMessage: (message: WorkerMessage) => void, onFailed: () => void) => {
  let worker: Worker | null = null;
  const start = (): Worker => {
    const started = new Worker(new URL("scout-worker.ts", import.meta.url), { type: "module" });
    started.addEventListener("message", ({ data }: MessageEvent<WorkerMessage>) => {
      onMessage(data);
    });
    // A late event of a worker already replaced says nothing about the one that runs.
    started.addEventListener("error", () => {
      if (worker !== started) return;
      started.terminate();
      worker = null;
      onFailed();
    });
    started.addEventListener("messageerror", () => {
      if (worker === started) onFailed();
    });
    return started;
  };
  return {
    open: () => {
      worker ??= start();
    },
    post: (request: WorkerRequest) => {
      worker ??= start();
      worker.postMessage(request, []);
    },
    close: () => {
      worker?.terminate();
      worker = null;
    },
  };
};

/** Stores what a load brought: a newly picked save, and the fifa.db of a picked game under its name. */
const storeLoaded = (
  withStore: (run: StoreRun) => void,
  before: SessionFiles,
  /** The session's files at the time of the call. */
  current: () => SessionFiles,
  gameDb: Uint8Array,
) => {
  const { stored: save } = current();
  if (save !== null && save !== before.stored)
    withStore(async (opened) => {
      const data = await bytes(save);
      // Forgotten or replaced while its bytes were read.
      if (current().stored === save) await opened.saveCareerSave(data);
    });
  const name = before.picked.game && pickedName(before.picked.game.started);
  if (name !== undefined) withStore(async (opened) => opened.saveGameDb(gameDb, name));
};

/** The session's files and the worker that loads them: `update` changes the files, `load` loads them. */
const createLoader = (dispatch: Dispatch<ScoutAction>, withStore: (run: StoreRun) => void) => {
  let files = NO_FILES;
  let lastRequestId = 0;
  /** The latest load has not ended yet. */
  let loading = false;
  const current = () => files;
  const shownId = () => files.shown?.requestId ?? 0;
  const tellUnusedSave = (answered = false) => {
    dispatch({ type: "unused-save", held: holdsUnusedSave(files), answered });
  };

  /** Loads the session's files, if there is a game; error: why the load before went without a file. */
  const load = (error?: LoadError): boolean => {
    const next = nextLoad(files);
    if (next === null) return false;
    const { started, ...request } = next;
    lastRequestId += 1;
    loading = true;
    const requestId = lastRequestId;
    dispatch({ type: "load-started", requestId, ...started, ...(error && { error }) });
    worker.post({ requestId, shown: shownId(), ...request });
    return true;
  };

  const endLoad = (message: LoadEnd) => {
    if (!loading || message.requestId !== lastRequestId) return;
    loading = false;
    const before = files;
    const ended = loadEnded(files, message);
    ({ files } = ended);
    if (message.type === "done") storeLoaded(withStore, before, current, message.result.gameDb);
    else if (ended.again !== null && load(ended.again)) return;
    tellUnusedSave(Object.hasOwn(before.picked, "save"));
    dispatch(actionOf(message));
  };

  const receive = (message: WorkerMessage) => {
    if (message.type === "done" || message.type === "failed") return endLoad(message);
    // A repair of a career no longer shown would be downloaded over the shown one.
    if (message.type === "repaired" && message.requestId !== shownId()) return;
    if (message.type === "graphics") {
      // Those of the shown game, also when a later load runs or has failed.
      if (message.requestId !== shownId()) return;
      files = graphicsRead(files);
      const { graphics } = message;
      if (graphics !== null) withStore(async (opened) => opened.saveGraphics(graphics));
    }
    dispatch(actionOf(message));
  };

  const worker = parsingWorker(receive, () => {
    const failure = { type: "failed", requestId: lastRequestId, error: WORKER_ERROR } as const;
    // With no load to end, the state still hears it: a list after signing may wait for the worker.
    if (loading) endLoad(failure);
    else dispatch(actionOf(failure));
  });

  return {
    worker,
    current,
    shownId,
    tellUnusedSave,
    load,
    update: (change: (held: SessionFiles) => SessionFiles) => {
      files = change(files);
    },
  };
};

/** @internal Tested alone: the hook runs it in an effect. */
export const createSession = (dispatch: Dispatch<ScoutAction>, onStorageFailed: () => void) => {
  /** The store once open; saves wait for it, so a game picked before it opens is still kept. */
  let store: Promise<ScoutStore> | null = null;
  const withStore = (run: StoreRun) => void store?.then(run).catch(onStorageFailed);
  const { worker, current, shownId, tellUnusedSave, load, update } = createLoader(
    dispatch,
    withStore,
  );

  const pickGame = (source: Blob, started: LoadStarted) => {
    update((files) => withGame(files, { source, started }));
    load();
  };

  /** Keeps picked save or language files for the next load, and loads the game with them. */
  const pickFiles = <K extends "save" | "locale">(
    stage: K,
    picked: NonNullable<LoadRequest[K]> | null,
    keep: (files: SessionFiles, picked: NonNullable<LoadRequest[K]>) => SessionFiles,
  ) => {
    if (picked === null) return dispatch({ type: "files-incomplete", stage });
    update((files) => keep(files, picked));
    if (!load()) tellUnusedSave(stage === "save");
  };

  return {
    /** Starts the worker, restores the stored state; resolves whether a game was stored. */
    open: async (isCancelled: () => boolean): Promise<boolean | null> => {
      worker.open();
      const opening = openStore(onStorageFailed);
      store = opening.then(({ store: opened }) => opened);
      const { stored } = await opening;
      if (isCancelled()) return null;
      restore(dispatch, stored);
      const { careerSave, gameDb, gameName } = stored;
      if (careerSave !== null) update((files) => ({ ...files, stored: blobs(careerSave) }));
      // A game picked while the store opened wins over the stored one.
      if (gameDb !== null && nextLoad(current()) === null)
        pickGame(new Blob([gameDb.slice()]), { restored: true, gameName });
      return gameDb !== null;
    },
    close: worker.close,
    /** Asks for the shown players' list in a profile. */
    requestSigned: (mode: ProfileMode) => {
      dispatch({ type: "signed-requested", mode });
      worker.post({ type: "signed", requestId: shownId(), mode });
    },
    /** Asks for a repaired save of the shown career for one player; null clears the pick. */
    requestRepair: (playerId: number | null) => {
      dispatch({ type: "repair-requested", playerId });
      if (playerId !== null) worker.post({ type: "repair", requestId: shownId(), playerId });
    },
    pickGame: (file: File) => {
      pickGame(file, { gameName: file.name });
    },
    pickSave: (picked: readonly File[]) => pickFiles("save", pickSaveFiles(picked), withSave),
    pickLocale: (picked: readonly File[]) =>
      pickFiles("locale", pickLocaleFiles(picked), withLocale),
    /** Drops the save from the session and the store, and loads the game without it. */
    forgetSave: () => {
      update(withoutSave);
      withStore(async (opened) => opened.saveCareerSave(null));
      tellUnusedSave(true);
      load();
    },
    /** Hands a file of the save in use back as picked. */
    downloadSave: (name: SaveFileName) =>
      downloadSaveFile(current().shown?.game.save ?? null, name),
    ...storeSaves(withStore),
  };
};

/**
 * Opens the store and the worker, restores preferences and the stored game, and loads picked files.
 * storageFailed: the local store failed to open or save, so some of it may not be remembered.
 */
export const useScoutFiles = (dispatch: Dispatch<ScoutAction>) => {
  const [storageFailed, setStorageFailed] = useState(false);
  const [session] = useState(() =>
    createSession(dispatch, () => {
      setStorageFailed(true);
    }),
  );
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void session
      .open(() => cancelled)
      .then((stored) => {
        if (stored !== null) setReady(true);
      });
    return () => {
      cancelled = true;
      session.close();
    };
  }, [session]);

  return {
    ready,
    storageFailed,
    pickGame: session.pickGame,
    pickSave: session.pickSave,
    pickLocale: session.pickLocale,
    forgetSave: session.forgetSave,
    downloadSave: session.downloadSave,
    requestSigned: session.requestSigned,
    requestRepair: session.requestRepair,
    savePreferences: session.savePreferences,
    saveLanguages: session.saveLanguages,
    saveWatchlist: session.saveWatchlist,
    saveNotes: session.saveNotes,
  };
};
