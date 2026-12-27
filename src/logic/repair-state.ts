// The repair of a stuck season in the state: which player was picked and how far building the repaired
// save got. Kept out of undo, like the profile's list after signing (signed-list.ts).
import type { SaveFiles } from "./load-scout.ts";
import type { ScoutState } from "./scout-state.ts";

/** Nothing picked, or the picked player's repair being built, ready with its save, or failed. */
export type RepairState =
  | null
  | { readonly playerId: number; readonly status: "building" }
  | {
      readonly playerId: number;
      readonly status: "ready";
      readonly save: SaveFiles<Uint8Array>;
    }
  | { readonly playerId: number; readonly status: "failed" };

export type RepairAction =
  | { readonly type: "repair-requested"; readonly playerId: number | null }
  | {
      readonly type: "save-repaired";
      readonly playerId: number;
      /** null: the save could not be built. */
      readonly save: SaveFiles<Uint8Array> | null;
    };

const REPAIR_ACTIONS: ReadonlySet<string> = new Set(["repair-requested", "save-repaired"]);

export const isRepairAction = (action: { readonly type: string }): action is RepairAction =>
  REPAIR_ACTIONS.has(action.type);

const repairAfter = (repair: RepairState, action: RepairAction): RepairState => {
  if (action.type === "repair-requested")
    return action.playerId === null ? null : { playerId: action.playerId, status: "building" };
  // A reply for another player, or before any pick, is not this repair.
  if (repair === null || repair.playerId !== action.playerId) return repair;
  return action.save === null
    ? { playerId: action.playerId, status: "failed" }
    : { playerId: action.playerId, status: "ready", save: action.save };
};

/** The state after an action of the repair, with one field: the picked player's repair or null. */
export const repairReducer = (state: ScoutState, action: RepairAction): ScoutState => {
  const repair = repairAfter(state.repair, action);
  return repair === state.repair ? state : { ...state, repair };
};

/** A failed worker message with no load running: a repair being built has failed. */
export const repairAfterFailure = (state: ScoutState): ScoutState => {
  const { repair } = state;
  return repair?.status === "building"
    ? { ...state, repair: { playerId: repair.playerId, status: "failed" } }
    : state;
};
