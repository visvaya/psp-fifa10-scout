// The phone table's head: the labels over the rows' numbers, scrolling with them under the pinned name,
// sorting by their column as the wide table's headings do.
import { memo } from "react";
import type { CSSProperties, Dispatch, RefObject } from "react";
import type { ScoutAction, ScoutSort } from "../logic/scout-state.ts";
import type { SortKey } from "../logic/sort-players.ts";
import { alignClass } from "./player-list.tsx";
import { TEXT } from "./text.ts";

/** A phone column's class: the cell's kind, its alignment, and whether it is pinned. */
export const pinnedClass = (kind: string, column: SortKey, left: string | undefined): string =>
  [kind, alignClass(column), left === undefined ? "" : "pinned"]
    .filter((name) => name !== "")
    .join(" ");

/** A column's label: it sorts by the column, another tap turns the order round. */
const LabelButton = (props: {
  className: string;
  column: SortKey;
  label: string;
  style?: CSSProperties | undefined;
  sort: ScoutSort;
  dispatch: Dispatch<ScoutAction>;
  onFocus?: ((label: HTMLElement) => void) | undefined;
}) => {
  const { column, label, sort } = props;
  const sorted = sort.key === column;
  return (
    <button
      type="button"
      className={props.className}
      style={props.style}
      data-sort={sorted ? sort.direction : undefined}
      aria-label={sorted ? TEXT.sortedBy(label, sort.direction) : label}
      onClick={() => {
        props.dispatch({ type: "sort-changed", key: column });
      }}
      onFocus={(event) => {
        props.onFocus?.(event.currentTarget);
      }}
    >
      {label}
    </button>
  );
};

/**
 * Labels over the phone rows' numbers, which sort by their column as the wide table's headings do; the
 * sorted one turns darker with a yellow line, its direction in the button's name.
 */
export const RowsHeader = memo(function RowsHeader(props: {
  ref: RefObject<HTMLDivElement | null>;
  columns: readonly SortKey[];
  labels: readonly string[];
  layout: CSSProperties;
  pinLeft: ReadonlyMap<SortKey, string>;
  sort: ScoutSort;
  dispatch: Dispatch<ScoutAction>;
  /** A label got the focus: the list scrolls it into view. */
  onLabelFocus: (label: HTMLElement) => void;
}) {
  const { ref, columns, labels, layout, pinLeft, sort, dispatch, onLabelFocus } = props;
  return (
    <div ref={ref} className="player-rows-header">
      <div className="player-rows-grid" style={layout}>
        {/* Every column named, the players' too (owner, 2026-11-05); it sorts by name. */}
        <LabelButton
          className="name-label pinned"
          column="name"
          label={TEXT.columns.name}
          sort={sort}
          dispatch={dispatch}
        />
        {columns.map((column, index) => {
          const left = pinLeft.get(column);
          return (
            <LabelButton
              key={column}
              className={pinnedClass("column-label", column, left)}
              column={column}
              label={labels[index] ?? ""}
              style={left === undefined ? undefined : { left }}
              sort={sort}
              dispatch={dispatch}
              onFocus={onLabelFocus}
            />
          );
        })}
      </div>
    </div>
  );
});
