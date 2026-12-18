// Which files the session holds and what the next load reads. A load brings everything picked since the
// last good one, so a pick never depends on which load carried it; only the latest load's end counts.
// Pure: use-scout-files.ts starts the loads and writes the store.
import type { LoadError, LoadRequest, SaveFiles, WorkerMessage } from "../logic/load-scout.ts";
import type { ScoutAction } from "../logic/scout-state.ts";

/** How a load started: a picked file's name, or the stored game with its name. */
export type LoadStarted = Pick<
  Extract<ScoutAction, { readonly type: "load-started" }>,
  "restored" | "gameName"
>;

/** A load's end; its phases, its graphics and the list after signing end none. */
export type LoadEnd = Extract<WorkerMessage, { readonly type: "done" | "failed" }>;

interface GameLoad {
  readonly source: Blob;
  readonly started: LoadStarted;
}

interface Picked {
  readonly game?: GameLoad;
  /** null: the game loads without a save, as the stored one does not fit it. */
  readonly save?: SaveFiles<Blob> | null;
  readonly locale?: NonNullable<LoadRequest["locale"]>;
}

export interface SessionFiles {
  /** The latest load that succeeded: what the screen shows. */
  readonly shown: {
    readonly requestId: number;
    /** A picked file until its graphics are read, then the fifa.db read from it. */
    readonly game: GameLoad;
    readonly gameDb: Blob;
    readonly save: SaveFiles<Blob> | null;
  } | null;
  /** What no load has succeeded with or failed on yet. */
  readonly picked: Picked;
  /** The save in the store: only a newer good save or the user removes it. */
  readonly stored: SaveFiles<Blob> | null;
}

export const NO_FILES: SessionFiles = { shown: null, picked: {}, stored: null };

/** A picked game is tried with the save picked for it, else with the stored one. */
export const withGame = (files: SessionFiles, game: GameLoad): SessionFiles => ({
  ...files,
  picked: { ...files.picked, game, save: files.picked.save ?? files.stored },
});

/** Without any save: a pick still loading does not come back either. */
export const withoutSave = ({ shown, picked }: SessionFiles): SessionFiles => ({
  shown: shown && { ...shown, save: null },
  picked: { ...picked, save: null },
  stored: null,
});

/** What the next load reads, and the one that runs; null without a game. */
export const nextLoad = ({
  shown,
  picked,
}: SessionFiles): (LoadRequest & { readonly started: LoadStarted }) | null => {
  const game = picked.game ?? shown?.game;
  if (game === undefined) return null;
  const save = picked.save === undefined ? (shown?.save ?? null) : picked.save;
  return {
    game: game.source,
    started: game.started,
    ...(save && { save }),
    ...(picked.locale && { locale: picked.locale }),
  };
};

/** The name of a game the user picked, which the store keeps it under; undefined for any other. */
export const pickedName = ({ restored, gameName }: LoadStarted): string | undefined =>
  restored === true ? undefined : (gameName ?? undefined);

const loadDone = (files: SessionFiles, requestId: number, gameDb: Blob): SessionFiles => {
  const { save = null } = nextLoad(files) ?? {};
  const read = files.picked.game ?? files.shown?.game;
  const fromFile = read !== undefined && pickedName(read.started) !== undefined;
  const game = fromFile ? read : { source: gameDb, started: {} };
  return { shown: { requestId, game, gameDb, save }, picked: {}, stored: save ?? files.stored };
};

/** The shown game's graphics are read, or it has none: from now on its fifa.db is enough. */
export const graphicsRead = ({ shown, ...files }: SessionFiles): SessionFiles => ({
  ...files,
  shown: shown && { ...shown, game: { source: shown.gameDb, started: {} } },
});

/**
 * The files after the latest load failed, without the one it failed on, and whether to load the rest
 * at once. A game whose save failed waits for a corrected one, unless nothing shows and the save is the
 * stored one: then the game loads without it, and the save stays in the store. Only a load without a
 * file it had starts again, so failures end.
 */
const loadFailed = (
  files: SessionFiles,
  { stage }: LoadError,
): { readonly files: SessionFiles; readonly again: boolean } => {
  const { shown, stored } = files;
  const { game, save, locale } = files.picked;
  const language = locale && { locale };
  if (stage === "locale") {
    const picked = { ...(game && { game }), ...(save !== undefined && { save }) };
    return { files: { ...files, picked }, again: Object.keys(picked).length > 0 };
  }
  if (stage === "game") {
    // The stored save was only tried with the game that failed.
    const picked = { ...(save && save !== stored && { save }), ...language };
    // Without a picked game it was the worker that failed.
    const again = game !== undefined && Object.keys(picked).length > 0;
    return { files: { ...files, picked }, again };
  }
  // The shown game has its own save to go back to.
  if (game === undefined)
    return { files: { ...files, picked: { ...language } }, again: Boolean(save && locale) };
  if (save !== stored)
    return { files: { ...files, picked: { game, save: stored, ...language } }, again: false };
  if (shown !== null)
    return { files: { ...files, picked: { game, save: null, ...language } }, again: false };
  // No longer the silent start with the stored game: the files screen shows what failed.
  const { restored: _restored, ...started } = game.started;
  const picked = { game: { ...game, started }, save: null, ...language };
  return { files: { ...files, picked }, again: true };
};

/** The files after the latest load, and whether to load again at once. */
export const loadEnded = (files: SessionFiles, message: LoadEnd): ReturnType<typeof loadFailed> =>
  message.type === "failed"
    ? loadFailed(files, message.error)
    : {
        files: loadDone(files, message.requestId, new Blob([message.result.gameDb.slice()])),
        again: false,
      };

/** The app keeps a save that the shown players do not use: it waits for a game, or does not fit it. */
export const holdsUnusedSave = ({ shown, picked, stored }: SessionFiles): boolean =>
  (picked.save ?? stored) !== null && (shown?.save ?? null) === null;
