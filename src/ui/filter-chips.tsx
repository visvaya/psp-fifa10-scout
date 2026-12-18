// The active filters as removable chips, one per filter, each with the value it takes.
import { useEffect, useMemo, useRef } from "react";
import type { Dispatch, JSX } from "react";
import type { Player } from "../logic/players.ts";
import { activeFilters } from "../logic/filter-changes.ts";
import type { ScoutAction, ScoutFilters } from "../logic/scout-state.ts";
import { chipText, namesById } from "./chip-text.ts";
import { SettingsActions } from "./settings-actions.tsx";
import type { Settings } from "./settings-actions.tsx";
import { TEXT } from "./text.ts";

/**
 * A removed chip takes the focus with it: it goes to the button now in its place in the bar, the next
 * chip or after the last one "Cofnij". removed: the place of the chip just removed.
 */
const useFocusAfterRemoval = () => {
  const bar = useRef<HTMLDivElement>(null);
  const removed = useRef<number | null>(null);
  useEffect(() => {
    if (removed.current === null) return;
    bar.current?.querySelectorAll("button")[removed.current]?.focus();
    removed.current = null;
  });
  return { bar, removed };
};

export const FilterChips = (props: {
  filters: ScoutFilters;
  /** The settings "Cofnij" and "Resetuj" beside the chips act on (owner, 2026-11-05). */
  settings: Settings;
  /** The loaded players, for the names of the chosen leagues, clubs and countries. */
  players: readonly Player[];
  positionName: (code: number) => string;
  /** Folded into one line that opens them, where the list needs the room (phones). */
  folded: boolean;
  dispatch: Dispatch<ScoutAction>;
}): JSX.Element | null => {
  const { players, positionName } = props;
  const names = useMemo(
    () => ({ positionName, byId: namesById(players) }),
    [players, positionName],
  );
  const ids = activeFilters(props.filters);
  const { bar, removed } = useFocusAfterRemoval();
  // With no chip left, the actions stay while there is a change to take back (after a reset, say).
  if (ids.length === 0 && props.settings.undo.length === 0) return null;
  const chips =
    ids.length === 0 ? null : (
      <ul className="chips" aria-label={TEXT.activeFilters}>
        {ids.map((id, index) => {
          const text = chipText(id, props.filters, names);
          return (
            <li key={id}>
              <button
                type="button"
                className="chip"
                aria-label={TEXT.removeFilter(text)}
                onClick={() => {
                  removed.current = index;
                  props.dispatch({ type: "filter-removed", id });
                }}
              >
                {text}
                <span aria-hidden="true">{TEXT.removeMark}</span>
              </button>
            </li>
          );
        })}
      </ul>
    );
  return (
    <div ref={bar} className="chips-bar">
      {props.folded && chips !== null ? (
        <details className="chips-fold">
          <summary>{TEXT.activeFiltersCount(ids.length)}</summary>
          {chips}
        </details>
      ) : (
        chips
      )}
      <SettingsActions
        settings={props.settings}
        className="chips-actions"
        dispatch={props.dispatch}
      />
    </div>
  );
};
