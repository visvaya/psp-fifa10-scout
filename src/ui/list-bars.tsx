// The bars above the player list: the search with the quick filters (wide) or "Filtry" and "Kolumny"
// (phone), then the count with the reset and the wide "Więcej filtrów" and "Kolumny", or the phone's sort.
import { useEffect, useState } from "react";
import type { Dispatch, JSX, RefObject } from "react";
import { PHONE_SORTS } from "../logic/column-picker.ts";
import { shownCurrency } from "../logic/currency.ts";
import { activeFilters } from "../logic/filter-changes.ts";
import type { ScoutAction, ScoutFilters, ScoutSort, ScoutState } from "../logic/scout-state.ts";
import type { SortKey } from "../logic/sort-players.ts";
import { ColumnPicker } from "./column-picker.tsx";
import { columnEye } from "./column-eye.tsx";
import { QuickFilters } from "./filter-quick.tsx";
import { Icon } from "./icon.tsx";
import { MessageBox } from "./message-box.tsx";
import { RESULTS_TITLE_ID } from "./player-list.tsx";
import { COLUMN_TEXT } from "./text-columns.ts";
import { TEXT } from "./text.ts";
import { FILTER_TEXT } from "./text-filters.ts";

/** Wait before announcing a count, so typing in the search does not speak at every key. */
const ANNOUNCE_DELAY_MS = 600;

const ResultCount = ({ count }: { count: number }) => {
  const [announced, setAnnounced] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => {
      setAnnounced(TEXT.resultCount(count));
    }, ANNOUNCE_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [count]);
  return (
    <>
      <p className="count" aria-hidden="true">
        {TEXT.resultCount(count)}
      </p>
      <output className="visually-hidden">{announced}</output>
    </>
  );
};

/** Phone: the orders no column head offers; it reads "Sortuj" while a column sorts. */
const PhoneSort = ({ sort, dispatch }: { sort: ScoutSort; dispatch: Dispatch<ScoutAction> }) => (
  <select
    aria-label={COLUMN_TEXT.sort}
    value={
      PHONE_SORTS.find(({ key, direction }) => key === sort.key && direction === sort.direction)
        ?.id ?? ""
    }
    onChange={(event) => {
      const choice = PHONE_SORTS.find(({ id }) => id === event.currentTarget.value);
      if (choice !== undefined)
        dispatch({ type: "sort-changed", key: choice.key, direction: choice.direction });
    }}
  >
    <option value="" disabled hidden>
      {COLUMN_TEXT.sort}
    </option>
    {PHONE_SORTS.map(({ id }) => (
      <option key={id} value={id}>
        {COLUMN_TEXT.phoneSorts[id]}
      </option>
    ))}
  </select>
);

/** Clearing filters removes the button pressed, so the keyboard moves to the results heading. */
const resetFilters = (dispatch: Dispatch<ScoutAction>): void => {
  document.getElementById(RESULTS_TITLE_ID)?.focus();
  dispatch({ type: "filters-reset" });
};

/** Takes back the last change without the panel; the last step removes the button, so the focus moves on. */
const UndoButton = ({ steps, dispatch }: { steps: number; dispatch: Dispatch<ScoutAction> }) => (
  <button
    type="button"
    className="link-button"
    onClick={() => {
      if (steps === 1) document.getElementById(RESULTS_TITLE_ID)?.focus();
      dispatch({ type: "undo" });
    }}
  >
    {TEXT.undo}
  </button>
);

export const NoMatches = ({ dispatch }: { dispatch: Dispatch<ScoutAction> }) => (
  <MessageBox kind="neutral" icon="filter" id="players-list" tabIndex={-1}>
    <p>{TEXT.noMatches}</p>
    <button
      type="button"
      className="button primary"
      onClick={() => {
        resetFilters(dispatch);
      }}
    >
      {TEXT.resetFilters}
    </button>
  </MessageBox>
);

/** The search field above the table: the text filter. */
const SearchBox = (props: {
  readonly filters: ScoutFilters;
  readonly dispatch: Dispatch<ScoutAction>;
}): JSX.Element => (
  <label className="search">
    <Icon name="search" size={18} />
    <input
      type="search"
      aria-label={FILTER_TEXT.searchLabel}
      placeholder={FILTER_TEXT.searchPlaceholder}
      value={props.filters.text ?? ""}
      onChange={(event) => {
        props.dispatch({ type: "filters-changed", filters: { text: event.currentTarget.value } });
      }}
    />
  </label>
);

export interface ListBarsProps {
  readonly state: ScoutState;
  readonly wide: boolean;
  readonly filtersOpen: boolean;
  readonly onFiltersOpen: (open: boolean) => void;
  readonly opener: RefObject<HTMLButtonElement | null>;
  readonly columns: readonly SortKey[];
  readonly automatic: readonly SortKey[];
  readonly picker: readonly SortKey[];
  readonly label: (column: SortKey) => string;
  readonly sort: ScoutSort;
  readonly count: number;
  readonly dispatch: Dispatch<ScoutAction>;
}

const FiltersButton = (props: {
  readonly open: boolean;
  readonly wide: boolean;
  readonly active: number;
  readonly opener: RefObject<HTMLButtonElement | null>;
  readonly onToggle: () => void;
}): JSX.Element => (
  <button
    ref={props.opener}
    type="button"
    className={props.open ? "pill on" : "pill"}
    aria-expanded={props.open}
    onClick={props.onToggle}
  >
    <Icon name="filter" size={props.wide ? 17 : 18} />
    {props.wide ? FILTER_TEXT.moreFilters(props.active) : TEXT.filtersWithCount(props.active)}
  </button>
);

const ResultsBar = (
  props: ListBarsProps & {
    readonly active: number;
    readonly buttonNode: JSX.Element;
    readonly pickerNode: JSX.Element;
  },
): JSX.Element => (
  <div className="results-bar">
    <ResultCount count={props.count} />
    {props.state.undo.length > 0 && !props.filtersOpen ? (
      <UndoButton steps={props.state.undo.length} dispatch={props.dispatch} />
    ) : null}
    {props.wide && props.active > 0 ? (
      <button
        type="button"
        className="link-button"
        onClick={() => {
          resetFilters(props.dispatch);
        }}
      >
        {TEXT.resetFilters}
      </button>
    ) : null}
    {props.wide ? (
      <>
        {props.buttonNode}
        {props.pickerNode}
      </>
    ) : (
      <PhoneSort sort={props.sort} dispatch={props.dispatch} />
    )}
  </div>
);

/** Above the table: the phone's search with "Filtry" and "Kolumny", or the search with the quick filters,
 * then the count, the reset, "Więcej filtrów" and "Kolumny" (wide), or the phone's sort. */
export const ListBars = (props: ListBarsProps): JSX.Element => {
  const { state, wide, dispatch } = props;
  const active = activeFilters(state.filters, state.myTeamId !== null).length;
  const picker = (
    <ColumnPicker
      keys={props.picker}
      shown={props.columns}
      automatic={props.automatic}
      pinned={state.pinnedColumns ?? []}
      label={props.label}
      wide={wide}
      dispatch={dispatch}
    />
  );
  const button = (
    <FiltersButton
      open={props.filtersOpen}
      wide={wide}
      active={active}
      opener={props.opener}
      onToggle={() => {
        props.onFiltersOpen(!props.filtersOpen);
      }}
    />
  );
  return (
    <>
      <div className="filter-row">
        <SearchBox filters={state.filters} dispatch={dispatch} />
        {wide ? (
          <QuickFilters
            filters={state.filters}
            myTeamId={state.myTeamId}
            showPotential={state.showPotential}
            currency={shownCurrency(state)}
            eye={columnEye(props.columns, props.automatic, dispatch)}
            dispatch={dispatch}
          />
        ) : (
          <>
            {button}
            {picker}
          </>
        )}
      </div>
      <ResultsBar {...props} active={active} buttonNode={button} pickerNode={picker} />
    </>
  );
};
