import { describe, expect, it } from "vitest";
import { initialScoutState, scoutReducer } from "./scout-state.ts";
import { actionOf } from "./worker-action.ts";
import { testPlayer } from "./test-support/player-fixtures.ts";

const SAVE = { dataBin: Uint8Array.of(1), paramSfo: Uint8Array.of(2) };

const loaded = () => {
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

describe("the repaired save in the state", () => {
  it("maps a repaired reply to the repaired save action", () => {
    const message = { type: "repaired", requestId: 3, playerId: 7, save: SAVE } as const;
    expect(actionOf(message)).toEqual({ type: "save-repaired", save: SAVE });
  });

  it("starts null, takes the reply and clears on a new load", () => {
    expect(initialScoutState.repairedSave).toBeNull();
    const repaired = scoutReducer(
      loaded(),
      actionOf({ type: "repaired", requestId: 1, playerId: 7, save: SAVE }),
    );
    expect(repaired.repairedSave).toBe(SAVE);
    expect(repaired.undo).toEqual([]);
    expect(
      scoutReducer(repaired, actionOf({ type: "repaired", requestId: 1, playerId: 7, save: null }))
        .repairedSave,
    ).toBeNull();
    const started = scoutReducer(repaired, { type: "load-started", requestId: 2 });
    expect(started.repairedSave).toBeNull();
    const result = {
      players: [testPlayer({ id: 1 })],
      myTeamId: null,
      career: null,
      curves: new Map(),
      languages: {},
      attachedLanguage: null,
    };
    expect(
      scoutReducer(repaired, {
        type: "load-started",
        requestId: 2,
      }).repairedSave,
    ).toBeNull();
    const succeeded = scoutReducer(scoutReducer(repaired, { type: "load-started", requestId: 2 }), {
      type: "load-succeeded",
      requestId: 2,
      ...result,
    });
    expect(succeeded.repairedSave).toBeNull();
  });
});
