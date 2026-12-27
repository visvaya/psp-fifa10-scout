// A file session over a stand-in worker and a store in memory, for the session's tests. Each test file
// mocks ./browser-store.ts itself, so the session opens the backend given here.
import { vi } from "vitest";
import type { WorkerMessage, WorkerRequest, LoadErrorKind } from "../../logic/load-scout.ts";
import { createScoutStore, memoryBackend } from "../../logic/scout-store.ts";
import type { ScoutAction } from "../../logic/scout-state.ts";
import { EMPTY_LOAD_RESULT } from "../../logic/test-support/player-fixtures.ts";
import { detectBackend } from "../browser-store.ts";
import { createSession } from "../use-scout-files.ts";

/** A session whose worker records its requests and replies when told. */
export const openSession = async (backend = memoryBackend()) => {
  vi.mocked(detectBackend).mockResolvedValue(backend);
  const posted: Exclude<
    WorkerRequest,
    { readonly type: "signed" } | { readonly type: "repair" }
  >[] = [];
  /** The requestIds the list after signing was asked for. */
  const signedAsked: number[] = [];
  /** The requests for a repaired save, with the shown load they named. */
  const repairsAsked: { readonly requestId: number; readonly playerId: number }[] = [];
  const workers: EventTarget[] = [];
  // A constructor function: the session calls `new Worker(...)`, which returns this stand-in.
  vi.stubGlobal(
    "Worker",
    vi.fn(function fakeWorker() {
      const worker = Object.assign(new EventTarget(), {
        postMessage: (request: WorkerRequest) => {
          if ("type" in request) {
            if (request.type === "signed") signedAsked.push(request.requestId);
            else repairsAsked.push({ requestId: request.requestId, playerId: request.playerId });
          } else posted.push(request);
        },
        terminate: () => undefined,
      });
      workers.push(worker);
      return worker;
    }),
  );
  const actions: ScoutAction[] = [];
  const session = createSession(
    (action) => {
      actions.push(action);
    },
    () => undefined,
  );
  await session.open(() => false);
  const reply = (message: WorkerMessage) => {
    workers.at(-1)?.dispatchEvent(new MessageEvent("message", { data: message }));
  };
  /** What the store holds under the key once the writes under way are done. */
  const stored = async (key: string): Promise<unknown> => {
    await settled();
    return backend.get(key);
  };
  return { session, workers, posted, signedAsked, repairsAsked, actions, reply, stored };
};

const settled = async () => new Promise((resolve) => setTimeout(resolve, 5));

/** A store that holds a game of one byte, 7, and a career save of one byte. */
export const storedCareer = async (byte: number) => {
  const backend = memoryBackend();
  const store = createScoutStore(backend);
  await store.saveGameDb(Uint8Array.of(7), "stored.iso");
  await store.saveCareerSave({ dataBin: Uint8Array.of(byte), paramSfo: new Uint8Array() });
  return backend;
};

/** The stored record of a career save of one byte. */
export const savedCareer = (byte: number) => ({
  schemaVersion: 1,
  value: { dataBin: Uint8Array.of(byte), paramSfo: new Uint8Array() },
});

export const gameFile = (name = "game.iso") => new File([name], name);
export const saveFiles = (byte: number) => [
  new File([Uint8Array.of(byte)], "DATA.BIN"),
  new File([], "PARAM.SFO"),
];
export const localeFiles = () => [new File([], "de.loc"), new File([], "string.idx")];

export const done = (requestId: number): WorkerMessage => ({
  type: "done",
  requestId,
  result: EMPTY_LOAD_RESULT,
});
export const failed = (
  requestId: number,
  stage: "game" | "save" | "locale",
  kind: LoadErrorKind = "damaged",
): WorkerMessage => ({ type: "failed", requestId, error: { stage, kind } });
/** A load's graphics message: one byte of graphics, or none. */
export const graphics = (requestId: number, byte: number | null): WorkerMessage => ({
  type: "graphics",
  requestId,
  graphics: byte === null ? null : { bytes: Uint8Array.of(byte), entries: [] },
});

/** The first byte of a posted save's DATA.BIN, null for a load without a save. */
export const saveByte = async (
  request: { readonly save?: { readonly dataBin: Blob } } | undefined,
) =>
  request?.save === undefined
    ? null
    : new Uint8Array(await request.save.dataBin.arrayBuffer()).at(0);
