// The user's choice of columns, over what the filters and the sort show on their own (columns.ts). A view
// setting: it is not a filter, so it stays out of the filter sets and the undo steps.
import { withPin } from "./column-pins.ts";
import type { ScoutAction, ScoutState } from "./scout-state.ts";
import type { SortKey } from "./sort-players.ts";

/** Columns the user turned on or off, the latest change last. */
export type ColumnPreference = Partial<Record<SortKey, "shown" | "hidden">>;

type ColumnAction = {
  readonly type: "column-shown";
  readonly key: SortKey;
  readonly shown: boolean;
  /** The column is in the automatic choice: a change that agrees with it is no choice, so it is dropped. */
  readonly automatic: boolean;
};

export type ColumnChange = ColumnAction | PinAction;

export const isColumnAction = (action: ScoutAction): action is ColumnChange =>
  action.type === "column-shown" || action.type === "column-pinned";

/** The state without the key's pin, the field itself gone when no pin is left. */
const unpinned = (state: ScoutState, key: SortKey): ScoutState => {
  const pinned = state.pinnedColumns;
  if (pinned === undefined || !pinned.includes(key)) return state;
  const left = withPin(pinned, key, false);
  const { pinnedColumns: _was, ...rest } = state;
  return left.length === 0 ? rest : { ...rest, pinnedColumns: left };
};

export const columnReducer = (state: ScoutState, action: ColumnChange): ScoutState => {
  if (action.type === "column-pinned") return pinReducer(state, action);
  // Moved to the end, so a column turned on again follows the ones turned on since.
  const { [action.key]: _was, ...others } = state.columns ?? {};
  const choice = action.shown ? "shown" : "hidden";
  const next = {
    ...state,
    columns: action.shown === action.automatic ? others : { ...others, [action.key]: choice },
  };
  // A hidden column cannot stay pinned.
  return action.shown ? next : unpinned(next, action.key);
};

/** A column pinned to stand beside the name on a phone, or unpinned. */
type PinAction = {
  readonly type: "column-pinned";
  readonly key: SortKey;
  readonly pin: boolean;
};

const pinReducer = (state: ScoutState, action: PinAction): ScoutState => {
  const pinned = withPin(state.pinnedColumns ?? [], action.key, action.pin);
  const { pinnedColumns: _was, ...rest } = state;
  return pinned.length === 0 ? rest : { ...rest, pinnedColumns: pinned };
};
