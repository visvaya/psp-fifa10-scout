// The active filters as removable chips, one per filter, each with the value it takes.
import { useEffect, useMemo, useRef } from "react";
import type { Dispatch, JSX, RefObject } from "react";
import type { Player } from "../logic/players.ts";
import { activeFilters } from "../logic/filter-changes.ts";
import type { FilterId, ScoutAction, ScoutFilters } from "../logic/scout-state.ts";
import { chipText, namesById } from "./chip-text.ts";
import { TEXT } from "./text.ts";

/**
 * A removed chip takes the focus with it: it goes to the button now in its place in the bar, else to the
 * filter panel's button. removed: the place of the chip just removed.
 */
const useFocusAfterRemoval = (fallback: RefObject<HTMLElement | null> | undefined) => {
  const bar = useRef<HTMLDivElement>(null);
  const removed = useRef<number | null>(null);
  useEffect(() => {
    if (removed.current === null) return;
    const next = bar.current?.querySelectorAll("button")[removed.current];
    (next ?? fallback?.current)?.focus();
    removed.current = null;
  });
  return { bar, removed };
};

export const FilterChips = (props: {
  filters: ScoutFilters;
  /** The loaded players, for the names of the chosen leagues, clubs and countries. */
  players: readonly Player[];
  positionName: (code: number) => string;
  /** Folded into one line that opens them, where the list needs the room (phones). */
  folded: boolean;
  /** Filters the row shows itself, whose chips are not repeated here. */
  hidden?: ReadonlySet<FilterId>;
  /** Without a career, filters that need one do not count (they are ignored by the list too). */
  career?: boolean;
  /** Where the keyboard goes after the last chip is removed. */
  fallback?: RefObject<HTMLElement | null> | undefined;
  dispatch: Dispatch<ScoutAction>;
}): JSX.Element | null => {
  const { players, positionName } = props;
  const names = useMemo(
    () => ({ positionName, byId: namesById(players) }),
    [players, positionName],
  );
  const hidden = props.hidden;
  const ids = activeFilters(props.filters, props.career ?? true).filter(
    (id) => hidden?.has(id) !== true,
  );
  const { bar, removed } = useFocusAfterRemoval(props.fallback);
  if (ids.length === 0) return null;
  const chips = (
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
      {props.folded ? (
        <details className="chips-fold">
          <summary>{TEXT.activeFiltersCount(ids.length)}</summary>
          {chips}
        </details>
      ) : (
        chips
      )}
    </div>
  );
};
