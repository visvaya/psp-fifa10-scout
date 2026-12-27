import { describe, expect, it } from "vitest";
import { initialScoutState, scoutReducer } from "./scout-state.ts";
import type { ScoutState } from "./scout-state.ts";
import { actionOf } from "./worker-action.ts";
import { testPlayer } from "./test-support/player-fixtures.ts";

const SAVE = { dataBin: Uint8Array.of(1), paramSfo: Uint8Array.of(2) };
const FAILURE = { stage: "game", kind: "unexpected" } as const;

const loaded = (): ScoutState => {
  const started = scoutReducer(initialScoutState, { type: "load-started", requestId: 1 });
  const result = {
    players: [testPlayer({ id: 1 })],
    myTeamId: null,
    career: null,
    curves: new Map(),
    languages: {},
    attachedLanguage: null,
  };
  return scoutReducer(started, { type: "load-succeeded", requestId: 1, ...result });
};

const requested = (playerId: number | null = 7): ScoutState =>
  scoutReducer(loaded(), { type: "repair-requested", playerId });

const replied = (save: typeof SAVE | null = SAVE, playerId = 7): ScoutState =>
  scoutReducer(requested(), actionOf({ type: "repaired", requestId: 1, playerId, save }));

describe("the repaired save in the state", () => {
  it("maps a repaired reply to the repaired save action, with its player", () => {
    const message = { type: "repaired", requestId: 3, playerId: 7, save: SAVE } as const;
    expect(actionOf(message)).toEqual({ type: "save-repaired", playerId: 7, save: SAVE });
  });

  it("starts null and builds the picked player's repair without entering undo", () => {
    expect(initialScoutState.repair).toBeNull();
    const building = requested();
    expect(building.repair).toEqual({ playerId: 7, status: "building" });
    expect(building.undo).toEqual([]);
  });

  it("takes the reply for the picked player, clearing with a new load", () => {
    const ready = replied();
    expect(ready.repair).toEqual({ playerId: 7, status: "ready", save: SAVE });
    expect(ready.undo).toEqual([]);
    const started = scoutReducer(ready, { type: "load-started", requestId: 2 });
    expect(started.repair).toBeNull();
    const building = scoutReducer(started, { type: "repair-requested", playerId: 7 });
    const result = {
      players: [testPlayer({ id: 1 })],
      myTeamId: null,
      career: null,
      curves: new Map(),
      languages: {},
      attachedLanguage: null,
    };
    expect(
      scoutReducer(building, { type: "load-succeeded", requestId: 2, ...result }).repair,
    ).toBeNull();
  });

  it("ignores a reply for another player, or before any player was picked", () => {
    const building = requested();
    const other = scoutReducer(
      building,
      actionOf({ type: "repaired", requestId: 1, playerId: 8, save: SAVE }),
    );
    expect(other.repair).toEqual({ playerId: 7, status: "building" });
    const noPick = loaded();
    const reply = scoutReducer(
      noPick,
      actionOf({ type: "repaired", requestId: 1, playerId: 7, save: SAVE }),
    );
    expect(reply.repair).toBeNull();
  });

  it("reports a reply without a save as failed", () => {
    expect(replied(null).repair).toEqual({ playerId: 7, status: "failed" });
  });

  it("clears the picked repair", () => {
    const cleared = scoutReducer(requested(), { type: "repair-requested", playerId: null });
    expect(cleared.repair).toBeNull();
    expect(cleared.undo).toEqual([]);
  });

  it("reports a crashed worker's failure as a failed repair when no load runs", () => {
    const state = requested();
    const failed = scoutReducer(state, { type: "load-failed", requestId: 5, error: FAILURE });
    expect(failed.repair).toEqual({ playerId: 7, status: "failed" });
    expect(failed.loading).toBeNull();
    expect(failed.error).toBeNull();
  });

  it("leaves a state without a repair alone when a failed message arrives with no load running", () => {
    const state = loaded();
    expect(scoutReducer(state, { type: "load-failed", requestId: 5, error: FAILURE })).toBe(state);
  });

  it("keeps a ready repair when a failed message arrives with no load running", () => {
    const ready = replied();
    expect(
      scoutReducer(ready, { type: "load-failed", requestId: 5, error: FAILURE }).repair,
    ).toEqual({ playerId: 7, status: "ready", save: SAVE });
  });
});
