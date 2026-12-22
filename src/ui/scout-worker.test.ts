// The worker's message handler over loads that end when told; what a load reads is loadScout's.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GraphicsPack } from "../data/game-graphics.ts";
import { readGameGraphics } from "../data/game-graphics.ts";
import { LoadFailure, loadScout } from "../logic/load-scout.ts";
import type { LoadResult, RepairSave, WorkerMessage, WorkerRequest } from "../logic/load-scout.ts";
import { EMPTY_LOAD_RESULT, testPlayer } from "../logic/test-support/player-fixtures.ts";

vi.mock("../data/game-graphics.ts");
vi.mock(import("../logic/load-scout.ts"), async (original) => ({
  ...(await original()),
  loadScout: vi.fn<typeof loadScout>(),
}));

const MODE = { afterSigning: true, atPeak: false } as const;
const PACK: GraphicsPack = { bytes: Uint8Array.of(1), entries: [] };

/** A promise settled from outside. */
const deferred = <T>() => {
  let settle: { resolve: (value: T) => void; reject: (error: Error) => void } | undefined;
  const promise = new Promise<T>((resolve, reject) => {
    settle = { resolve, reject };
  });
  if (settle === undefined) throw new Error("a promise runs its executor at once");
  return { promise, ...settle };
};

const settled = async () => new Promise((resolve) => setTimeout(resolve));

/** A worker whose loads and graphics end when told; each load's career has one player, with its id. */
const startWorker = async () => {
  const messages: WorkerMessage[] = [];
  let listener: ((event: { data: WorkerRequest }) => void) | undefined;
  const receive = (data: WorkerRequest) => listener?.({ data });
  vi.stubGlobal("postMessage", (message: WorkerMessage) => messages.push(message));
  vi.stubGlobal("addEventListener", (_type: string, added: typeof listener) => {
    listener = added;
  });
  const ends = new Map<number, { done: () => Promise<void>; failed: () => Promise<void> }>();
  const request = (requestId: number, shown: number, canRepair = true) => {
    const { promise, resolve, reject } = deferred<LoadResult>();
    const repair: RepairSave = (playerId) => {
      if (!canRepair || playerId !== requestId) throw new Error("not a candidate");
      return { dataBin: Uint8Array.of(requestId), paramSfo: Uint8Array.of(playerId) };
    };
    vi.mocked(loadScout).mockImplementationOnce(async (_input, _onPhase, onCareer) => {
      const result = await promise;
      onCareer?.(() => [testPlayer({ id: requestId })], repair);
      return result;
    });
    ends.set(requestId, {
      done: async () => {
        resolve({ ...EMPTY_LOAD_RESULT, gameDb: Uint8Array.of(9) });
        await settled();
      },
      failed: async () => {
        reject(new LoadFailure({ stage: "save", kind: "damaged" }, null));
        await settled();
      },
    });
    receive({ requestId, shown, game: new Blob() });
  };
  /** The graphics reads under way, each ended with PACK or, once not wanted, with null. */
  const reads: (() => Promise<void>)[] = [];
  vi.mocked(readGameGraphics).mockImplementation(async (_read, _size, stillWanted) => {
    const { promise, resolve } = deferred<GraphicsPack | null>();
    reads.push(async () => {
      resolve(stillWanted() ? PACK : null);
      await settled();
    });
    return promise;
  });
  await import("./scout-worker.ts");
  return {
    request,
    reads,
    end: (requestId: number) => ends.get(requestId),
    /** The ids of the players in the list after signing of a load, null for none. */
    signedOf: (requestId: number) => {
      receive({ type: "signed", requestId, mode: MODE });
      const answer = messages.at(-1);
      return answer?.type === "signed" ? (answer.players?.map(({ id }) => id) ?? null) : undefined;
    },
    graphicsOf: () =>
      messages.flatMap((message) =>
        message.type === "graphics" ? [[message.requestId, message.graphics !== null]] : [],
      ),
    repairedOf: (requestId: number, playerId: number) => {
      receive({ type: "repair", requestId, playerId });
      const answer = messages.at(-1);
      return answer?.type === "repaired" ? answer : undefined;
    },
  };
};

beforeEach(() => {
  vi.resetModules();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the list after signing", () => {
  it("is the newer load's when an older one ends after it", async () => {
    const worker = await startWorker();
    worker.request(1, 0);
    worker.request(2, 0);
    await worker.end(2)?.done();
    await worker.end(1)?.done();
    expect(worker.signedOf(2)).toEqual([2]);
    expect(worker.signedOf(1)).toBeNull();
  });

  it("is the shown load's after a good load the UI dropped and one that failed", async () => {
    const worker = await startWorker();
    worker.request(1, 0);
    await worker.end(1)?.done();
    worker.request(2, 1);
    await worker.end(2)?.done();
    worker.request(3, 1);
    await worker.end(3)?.failed();
    expect(worker.signedOf(1)).toEqual([1]);
    expect(worker.signedOf(2)).toBeNull();
  });
});

describe("the graphics", () => {
  it("of the shown game are read again when the load that stopped their reading fails", async () => {
    const worker = await startWorker();
    worker.request(1, 0);
    await worker.end(1)?.done();
    worker.request(2, 1);
    await worker.reads[0]?.();
    expect(worker.graphicsOf()).toEqual([]);
    await worker.end(2)?.failed();
    await worker.reads[1]?.();
    expect(worker.graphicsOf()).toEqual([[1, true]]);
    // Sent once: a further failed load reads none.
    worker.request(3, 1);
    await worker.end(3)?.failed();
    expect(worker.reads).toHaveLength(2);
  });

  it("are read by the load that took over once it succeeds, and not for a superseded one", async () => {
    const worker = await startWorker();
    worker.request(1, 0);
    worker.request(2, 0);
    await worker.end(2)?.done();
    await worker.end(1)?.done();
    await worker.reads[0]?.();
    expect(worker.reads).toHaveLength(1);
    expect(worker.graphicsOf()).toEqual([[2, true]]);
  });
});

describe("the repaired save", () => {
  it("is built for the shown load and refuses a non-candidate or an unknown load", async () => {
    const worker = await startWorker();
    worker.request(1, 0);
    await worker.end(1)?.done();
    expect(worker.repairedOf(1, 1)).toEqual({
      type: "repaired",
      requestId: 1,
      playerId: 1,
      save: { dataBin: Uint8Array.of(1), paramSfo: Uint8Array.of(1) },
    });
    expect(worker.repairedOf(1, 2)).toEqual({
      type: "repaired",
      requestId: 1,
      playerId: 2,
      save: null,
    });
    expect(worker.repairedOf(99, 1)).toEqual({
      type: "repaired",
      requestId: 99,
      playerId: 1,
      save: null,
    });
  });

  it("is null for a load without repair and stays for the shown load after graphics", async () => {
    const worker = await startWorker();
    worker.request(1, 0, false);
    await worker.end(1)?.done();
    expect(worker.repairedOf(1, 1)).toEqual({
      type: "repaired",
      requestId: 1,
      playerId: 1,
      save: null,
    });
    worker.request(2, 0);
    await worker.end(2)?.done();
    await worker.reads[0]?.();
    expect(worker.repairedOf(2, 2)).toEqual({
      type: "repaired",
      requestId: 2,
      playerId: 2,
      save: { dataBin: Uint8Array.of(2), paramSfo: Uint8Array.of(2) },
    });
  });
});
