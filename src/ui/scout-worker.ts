// The worker that parses the user's files off the UI thread: one WorkerRequest in, phase messages
// and one result or failure out. It reads the picked files; loadScout decides what to read. It keeps
// a career's list after signing unbuilt until a "signed" request asks for it. After a load's result it
// reads the game's graphics: null for a bare fifa.db or when they cannot be read.
import { readGameGraphics } from "../data/game-graphics.ts";
import type { GraphicsPack } from "../data/game-graphics.ts";
import { classifyLoadError, LoadFailure, loadScout } from "../logic/load-scout.ts";
import type {
  FileSource,
  LoadInput,
  LoadRequest,
  RepairSave,
  SaveFiles,
  SignedBuild,
  WorkerMessage,
  WorkerRequest,
} from "../logic/load-scout.ts";
import type { Player } from "../logic/players.ts";
import type { ProfileMode } from "../logic/player-rating.ts";

const bytesOf = async (blob: Blob): Promise<Uint8Array> => new Uint8Array(await blob.arrayBuffer());

const fileSource = (blob: Blob): FileSource => ({ size: blob.size, bytes: () => bytesOf(blob) });

const inputOf = ({ game, save, locale }: LoadRequest): LoadInput => ({
  game: {
    size: game.size,
    read: (offset, length) => bytesOf(game.slice(offset, offset + length)),
  },
  ...(save && { save: { dataBin: fileSource(save.dataBin), paramSfo: fileSource(save.paramSfo) } }),
  ...(locale && {
    locale: { ...locale, loc: fileSource(locale.loc), idx: fileSource(locale.idx) },
  }),
});

const post = (message: WorkerMessage, transfer: Transferable[] = []): void => {
  globalThis.postMessage(message, { transfer });
};

/** The id of the latest load asked for: a load it superseded changes nothing here. */
let latestLoad = 0;

interface Loaded {
  /** The list after signing, built only when the UI asks for it; undefined without a career. */
  readonly build: SignedBuild | undefined;
  /** The repair for the loaded career, built only when the UI asks for it; undefined without one. */
  readonly repair: RepairSave | undefined;
  /** The game whose graphics are still to be read; null once sent. */
  readonly unread: LoadInput["game"] | null;
}
/**
 * The loads that succeeded, by id: the one the UI shows, which every load request names, and any that
 * ended after it, as the UI may have asked for another load before it heard.
 */
const loads = new Map<number, Loaded>();

const handleSigned = (requestId: number, mode: ProfileMode): void => {
  let players: readonly Player[] | null = null;
  try {
    players = loads.get(requestId)?.build?.(mode) ?? null;
  } catch {
    // A list that cannot be built leaves the players before signing; the UI says so.
  }
  post({ type: "signed", requestId, players, mode });
};

const handleRepair = (requestId: number, playerId: number): void => {
  let save: SaveFiles<Uint8Array> | null = null;
  try {
    save = loads.get(requestId)?.repair?.(playerId) ?? null;
  } catch {
    // A save that cannot be built leaves no download; the UI says so.
  }
  post({ type: "repaired", requestId, playerId, save });
};

/**
 * A load's graphics still to be read, sent without a copy. A newer load stops the reading; if it fails,
 * the graphics of the game still shown are read again.
 */
const postGraphics = async (requestId: number): Promise<void> => {
  const { build, repair, unread: game = null } = loads.get(requestId) ?? {};
  if (game === null) return;
  const startedIn = latestLoad;
  const stillWanted = () => latestLoad === startedIn;
  let graphics: GraphicsPack | null = null;
  try {
    graphics = await readGameGraphics(game.read, game.size, stillWanted);
  } catch {
    // The tool works without them.
  }
  if (!stillWanted()) return;
  loads.set(requestId, { build, repair, unread: null });
  post({ type: "graphics", requestId, graphics }, graphics === null ? [] : [graphics.bytes.buffer]);
};

type LoadOnlyRequest = Exclude<
  WorkerRequest,
  { readonly type: "signed" } | { readonly type: "repair" }
>;

const handle = async ({ requestId, shown, ...request }: LoadOnlyRequest) => {
  latestLoad = requestId;
  for (const id of loads.keys()) if (id !== shown) loads.delete(id);
  const career: { build: SignedBuild | undefined; repair: RepairSave | undefined } = {
    build: undefined,
    repair: undefined,
  };
  const input = inputOf(request);
  try {
    const result = await loadScout(
      input,
      (phase) => {
        post({ type: "phase", requestId, phase });
      },
      (build, repair) => {
        career.build = build;
        career.repair = repair;
      },
    );
    const latest = requestId === latestLoad;
    if (latest) {
      loads.set(requestId, {
        build: career.build,
        repair: career.repair,
        unread: input.game,
      });
    }
    const kept = latest && career.build !== undefined;
    // The bytes go to the UI without a copy, which detaches them here; the list after signing still
    // reads the database, so a kept career's load sends a copy and keeps them.
    const gameDb = kept ? result.gameDb.slice() : result.gameDb;
    post({ type: "done", requestId, result: { ...result, gameDb } }, [gameDb.buffer]);
  } catch (error) {
    const failure = error instanceof LoadFailure ? error.error : classifyLoadError("game", error);
    post({ type: "failed", requestId, error: failure });
    if (requestId === latestLoad) await postGraphics(shown);
    return;
  }
  await postGraphics(requestId);
};

globalThis.addEventListener("message", ({ data }: MessageEvent<WorkerRequest>) => {
  if (!("type" in data)) {
    void handle(data);
    return;
  }
  if (data.type === "signed") handleSigned(data.requestId, data.mode);
  else handleRepair(data.requestId, data.playerId);
});
