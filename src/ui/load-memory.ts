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
  /** The save it loads with unless another is picked; null once the game refused it, or without one. */
  readonly save: SaveFiles<Blob> | null;
}

interface Picked {
  readonly game?: GameLoad;
  /** null: the user removed the save. */
  readonly save?: SaveFiles<Blob> | null;
  readonly locale?: NonNullable<LoadRequest["locale"]>;
  /** A save picked for a game that failed: the next picked game gets it, never the one shown. */
  readonly laterSave?: SaveFiles<Blob>;
}

export interface SessionFiles {
  /** The latest load that succeeded: what the screen shows. */
  readonly shown: {
    readonly requestId: number;
    /** A picked file until its graphics are read, then the fifa.db read from it. */
    readonly game: GameLoad;
    readonly gameDb: Blob;
  } | null;
  /** What no load has succeeded with or failed on yet. */
  readonly picked: Picked;
  /** The save in the store: only a newer good save or the user removes it. */
  readonly stored: SaveFiles<Blob> | null;
}

export const NO_FILES: SessionFiles = { shown: null, picked: {}, stored: null };

/** A picked game is tried with the save picked for it, else with the stored one. */
export const withGame = (
  { picked, ...files }: SessionFiles,
  game: Omit<GameLoad, "save">,
): SessionFiles => {
  const { laterSave, ...rest } = picked;
  const save = picked.save ?? laterSave;
  return {
    ...files,
    picked: { ...rest, game: { ...game, save: files.stored }, ...(save && { save }) },
  };
};

export const withSave = (files: SessionFiles, save: SaveFiles<Blob>): SessionFiles => {
  const { laterSave: _replaced, ...picked } = files.picked;
  return { ...files, picked: { ...picked, save } };
};

export const withLocale = (
  files: SessionFiles,
  locale: NonNullable<LoadRequest["locale"]>,
): SessionFiles => ({ ...files, picked: { ...files.picked, locale } });

/** Without any save: a pick still loading does not come back either. */
export const withoutSave = ({ shown, picked }: SessionFiles): SessionFiles => {
  const { game, locale } = picked;
  return {
    shown: shown && { ...shown, game: { ...shown.game, save: null } },
    picked: {
      ...(game && { game: { ...game, save: null } }),
      ...(locale && { locale }),
      save: null,
    },
    stored: null,
  };
};

/** What the next load reads, and the one that runs; null without a game. */
export const nextLoad = ({
  shown,
  picked,
}: SessionFiles): (LoadRequest & { readonly started: LoadStarted }) | null => {
  const game = picked.game ?? shown?.game;
  if (game === undefined) return null;
  const save = picked.save === undefined ? game.save : picked.save;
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
  const { laterSave } = files.picked;
  const read = files.picked.game ?? files.shown?.game;
  const fromFile = read !== undefined && pickedName(read.started) !== undefined;
  const game = fromFile ? { ...read, save } : { source: gameDb, started: {}, save };
  return {
    shown: { requestId, game, gameDb },
    picked: { ...(laterSave && { laterSave }) },
    stored: save ?? files.stored,
  };
};

/** The shown game's graphics are read, or it has none: from now on its fifa.db is enough. */
export const graphicsRead = ({ shown, ...files }: SessionFiles): SessionFiles => ({
  ...files,
  shown: shown && {
    ...shown,
    game: { source: shown.gameDb, started: {}, save: shown.game.save },
  },
});

interface Failed {
  readonly picked: Picked;
  /** Why the next load, started at once, goes without a file; null: none starts. */
  readonly again: LoadError | null;
}

/**
 * What stays picked after a load failed on one file. Only a load without a file it had starts again, so
 * failures end. A game that refuses a picked save waits for a corrected one; one that refuses the stored
 * save loads without it, and the save stays in the store.
 */
const afterFailure = (picked: Picked, error: LoadError): Failed => {
  const { game, save } = picked;
  if (error.stage === "locale") {
    const { locale: _failed, ...rest } = picked;
    return { picked: rest, again: game !== undefined || save !== undefined ? error : null };
  }
  if (error.stage === "game") {
    // Without a picked game it was the worker that failed.
    if (game === undefined) return { picked, again: null };
    const { game: _failed, save: _moved, ...rest } = picked;
    if (save) return { picked: { ...rest, laterSave: save }, again: null };
    return { picked: rest, again: rest.locale === undefined && save !== null ? null : error };
  }
  if (save) {
    const { save: _failed, ...rest } = picked;
    const goesOn = game === undefined && rest.locale !== undefined;
    return { picked: rest, again: goesOn ? error : null };
  }
  if (game === undefined) return { picked, again: null };
  // No longer the silent start with the stored game: the files screen shows what failed.
  const { restored: _restored, ...started } = game.started;
  return {
    picked: { ...picked, game: { ...game, started, save: null } },
    // The stored save loaded before, so it is not damaged: it is not this game's.
    again: error.kind === "unexpected" ? error : { ...error, kind: "save-mismatch" },
  };
};

/** The files after the latest load, and the error to load again at once with, if any. */
export const loadEnded = (
  files: SessionFiles,
  message: LoadEnd,
): { readonly files: SessionFiles } & Pick<Failed, "again"> => {
  if (message.type === "failed") {
    const { picked, again } = afterFailure(files.picked, message.error);
    return { files: { ...files, picked }, again };
  }
  const gameDb = new Blob([message.result.gameDb.slice()]);
  return { files: loadDone(files, message.requestId, gameDb), again: null };
};

/** The app keeps a save that the shown players do not use: it waits for a game, or does not fit it. */
export const holdsUnusedSave = ({ shown, picked, stored }: SessionFiles): boolean =>
  (picked.save ?? picked.laterSave ?? stored) !== null && (shown?.game.save ?? null) === null;
