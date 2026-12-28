import { useDeferredValue, useEffect, useMemo, useState } from "react";
import type { Dispatch, JSX } from "react";
import { pickerColumns, PHONE_SORTS } from "../logic/column-picker.ts";
import { effectiveColumns, tableColumns } from "../logic/columns.ts";
import type { KeyContext } from "../logic/columns.ts";
import {
  filterPlayers,
  isFlagKey,
  isRangeKey,
  peakField,
  peakFields,
  rangedAttributes,
} from "../logic/filter-players.ts";
import { phoneColumns } from "../logic/phone-columns.ts";
import type { Player } from "../logic/players.ts";
import { effectiveFilters } from "../logic/effective-filters.ts";
import { shownCurrency } from "../logic/currency.ts";
import { activeFilters } from "../logic/filter-changes.ts";
import type { ScoutAction, ScoutFilters, ScoutSort, ScoutState } from "../logic/scout-state.ts";
import { sortPlayers } from "../logic/sort-players.ts";
import type { SortKey } from "../logic/sort-players.ts";
import { watchedIds } from "../logic/watchlist.ts";
import type { WatchEntry } from "../logic/watchlist.ts";
import { ColumnPicker } from "./column-picker.tsx";
import { FilterChips } from "./filter-chips.tsx";
import { TIE_RULES } from "../logic/best-peak.ts";
import { FilterForm } from "./filter-form.tsx";
import { FilterSets } from "./filter-sets.tsx";
import { DialogButton } from "./modal-dialog.tsx";
import { useListScrollPlace } from "./list-scroll.ts";
import type { ListScroll } from "./list-scroll.ts";
import { columnLabel, PlayerTable, RESULTS_TITLE_ID } from "./player-list.tsx";
import { PlayerCards } from "./player-rows.tsx";
import { ratingAbbreviation } from "./position-name.tsx";
import { NAV_TEXT } from "./text-navigation.ts";
import { COLUMN_TEXT } from "./text-columns.ts";
import { TEXT } from "./text.ts";
import { useFontLoads } from "./use-font-loads.ts";

/** Wait before announcing a count, so typing in the search does not speak at every key. */
const ANNOUNCE_DELAY_MS = 600;

const NO_PINS: readonly SortKey[] = [];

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

const NoMatches = ({ dispatch }: { dispatch: Dispatch<ScoutAction> }) => (
  <div className="empty">
    <p>{TEXT.noMatches}</p>
    <button
      type="button"
      className="button primary"
      onClick={() => {
        dispatch({ type: "filters-reset" });
      }}
    >
      {TEXT.resetFilters}
    </button>
  </div>
);

const NO_ENTRIES: readonly WatchEntry[] = [];

/** The ids on the watchlist, a new set only when the list changes. */
const useWatchedIds = (watchlist: readonly WatchEntry[]): ReadonlySet<number> =>
  useMemo(() => watchedIds(watchlist), [watchlist]);

/** The filtered and sorted players; deferred so typing stays responsive. */
const useVisiblePlayers = (
  players: readonly Player[],
  state: ScoutState,
  collator: Intl.Collator,
) => {
  const filters = useDeferredValue(state.filters);
  const sort = useDeferredValue(state.sort);
  // The list matters only while its field is set, so adding a player with it off filters nothing again.
  const listed = useWatchedIds(filters.onList === undefined ? NO_ENTRIES : state.watchlist);
  // The stored peak sort reads the best position's peak while peakAtBest is on; headers mark that key.
  const atBest = filters.peakAtBest === true;
  const shownSort = useMemo(
    () => ({ key: peakField(sort.key, atBest), direction: sort.direction }),
    [sort, atBest],
  );
  const visible = useMemo(
    () =>
      sortPlayers(
        filterPlayers(players, effectiveFilters(filters, state.myTeamId, listed)),
        shownSort.key,
        shownSort.direction,
        { ratingCode: filters.positionRating?.code, collator },
      ),
    [players, filters, shownSort, state.myTeamId, listed, collator],
  );
  return { visible, sort: shownSort, atBest };
};

/**
 * The columns both the list and the filters' eyes go by: the layout's automatic ones, and those with the
 * user's choice applied. Prices and peaks exist only in a career.
 */
const useColumns = (state: ScoutState, players: readonly Player[], wide: boolean) => {
  const { showPotential, columns, myTeamId, afterSigning, sort } = state;
  const { positionRating, ranges } = state.filters;
  const priced = useMemo(() => players.some((player) => player.price !== null), [players]);
  const projected = useMemo(() => players.some((player) => player.peak !== null), [players]);
  return useMemo(() => {
    const ratingCode = positionRating?.code ?? null;
    const automatic = wide
      ? tableColumns({
          ratingCode,
          showPotential,
          ranged: rangedAttributes(ranges),
          priced,
          projected,
        })
      : phoneColumns({
          showPotential,
          ratingCode,
          ratingPeakSet: positionRating?.peak !== undefined,
          ranges,
          sortKey: sort.key,
          columns,
        });
    const context: KeyContext = {
      showPotential,
      ratingCode,
      career: myTeamId !== null,
      afterSigning: afterSigning === true,
    };
    const effective = effectiveColumns(automatic, columns, context);
    // A sorted column the user showed stays where they put it; marking it automatic here lets unticking
    // it store a hidden choice rather than drop the shown one back into the sort's automatic choice.
    const sortAdds =
      isRangeKey(sort.key) ||
      isFlagKey(sort.key) ||
      (sort.key === "positionPeak" && ratingCode !== null);
    const choiceAutomatic =
      !wide && sortAdds && columns?.[sort.key] === "shown" && !automatic.includes(sort.key)
        ? [...automatic, sort.key]
        : automatic;
    return { columns: effective, automatic: choiceAutomatic, picker: pickerColumns(context) };
  }, [
    wide,
    showPotential,
    columns,
    myTeamId,
    afterSigning,
    sort.key,
    positionRating,
    ranges,
    priced,
    projected,
  ]);
};

/** On a phone: the filter form in a dialog; the other views are in the tab bar. */
const PhoneButton = (props: { state: ScoutState; form: JSX.Element }) => (
  <DialogButton
    label={TEXT.filtersWithCount(activeFilters(props.state.filters).length)}
    title={TEXT.filters}
    className="sheet"
    buttonClassName="button primary"
  >
    {props.form}
  </DialogButton>
);

const hasFilters = (filters: ScoutFilters): boolean => activeFilters(filters).length > 0;

interface ListViewProps {
  readonly state: ScoutState;
  readonly players: readonly Player[];
  /** The order of club, league and country names in the chosen language. */
  readonly collator: Intl.Collator;
  /** Position names in the chosen language (positionNameIn). */
  readonly positionName: (code: number) => string;
  readonly wide: boolean;
  readonly scroll: ListScroll;
  readonly dispatch: Dispatch<ScoutAction>;
}

/** The columns, rating and list component for the shown results. */
const useResultsView = (props: {
  readonly state: ScoutState;
  readonly columns: readonly SortKey[];
  readonly atBest: boolean;
  readonly positionName: (code: number) => string;
  readonly wide: boolean;
}) => {
  const { state, columns, atBest, positionName, wide } = props;
  const shownColumns = useMemo(() => peakFields(columns, atBest), [columns, atBest]);
  const ratingCode = state.filters.positionRating?.code ?? null;
  const ratingName = ratingCode === null ? null : ratingAbbreviation(ratingCode, positionName);
  const List = wide ? PlayerTable : PlayerCards;
  const fontLoads = useFontLoads();
  return { shownColumns, ratingCode, ratingName, List, fontLoads };
};

/** Above the table: the count, "Wyczyść filtry" while a filter is set, the phone's filters and sort, "Kolumny". */
const ResultsBar = (props: {
  readonly state: ScoutState;
  readonly wide: boolean;
  readonly form: JSX.Element;
  readonly sort: ScoutSort;
  readonly columns: readonly SortKey[];
  readonly automatic: readonly SortKey[];
  readonly picker: readonly SortKey[];
  readonly label: (column: SortKey) => string;
  readonly count: number;
  readonly dispatch: Dispatch<ScoutAction>;
}): JSX.Element => {
  const { state, wide, form, sort, columns, automatic, picker, label, count, dispatch } = props;
  return (
    <div className="results-bar">
      <ResultCount count={count} />
      {hasFilters(state.filters) ? (
        <button
          type="button"
          className="link-button"
          onClick={() => {
            dispatch({ type: "filters-reset" });
          }}
        >
          {TEXT.resetFilters}
        </button>
      ) : null}
      {wide ? null : <PhoneButton state={state} form={form} />}
      {wide ? null : <PhoneSort sort={sort} dispatch={dispatch} />}
      <ColumnPicker
        keys={picker}
        shown={columns}
        automatic={automatic}
        pinned={state.pinnedColumns ?? NO_PINS}
        label={label}
        wide={wide}
        dispatch={dispatch}
      />
    </div>
  );
};

interface ListResultsProps extends ListViewProps {
  readonly form: JSX.Element;
  readonly columns: readonly SortKey[];
  readonly automatic: readonly SortKey[];
  readonly picker: readonly SortKey[];
}

/** The shown players and the list view for them: their columns, api and scroll place. */
const useShownList = (props: ListResultsProps) => {
  const { state, players, collator, positionName, wide, columns, scroll } = props;
  const { visible, sort, atBest } = useVisiblePlayers(players, state, collator);
  const watched = useWatchedIds(state.watchlist);
  const { initialOffset, rememberScroll } = useListScrollPlace(scroll, visible);
  const { shownColumns, ratingCode, ratingName, List, fontLoads } = useResultsView({
    state,
    columns,
    atBest,
    positionName,
    wide,
  });
  const pinned = useMemo(
    () => peakFields(state.pinnedColumns ?? NO_PINS, atBest),
    [state.pinnedColumns, atBest],
  );
  const label = (column: SortKey) =>
    columnLabel(peakField(column, atBest), ratingName, shownCurrency(state));
  const listProps = {
    players: visible,
    allPlayers: players,
    sort,
    columns: shownColumns,
    ratingCode,
    ratingName,
    currency: shownCurrency(state),
    watchedIds: watched,
    openPlayerId: state.openPlayerId,
    pinnedColumns: pinned,
    alwaysPortraits: state.alwaysPortraits === true,
    initialOffset,
    onScrollOffset: rememberScroll,
    dispatch: props.dispatch,
  };
  return { visible, sort, List, fontLoads, label, listProps };
};

/** The filtered and sorted list with its bar above; the filter form opens from it on phones. */
const ListResults = (props: ListResultsProps): JSX.Element => {
  const { state, players, positionName, wide, form, columns, automatic, picker, dispatch } = props;
  const { visible, sort, List, fontLoads, label, listProps } = useShownList(props);
  return (
    <section className="results" aria-labelledby={RESULTS_TITLE_ID}>
      <h2 id={RESULTS_TITLE_ID} className="visually-hidden view-heading" tabIndex={-1}>
        {NAV_TEXT.players}
      </h2>
      <ResultsBar
        state={state}
        wide={wide}
        form={form}
        sort={sort}
        columns={columns}
        automatic={automatic}
        picker={picker}
        label={label}
        count={visible.length}
        dispatch={dispatch}
      />
      <FilterChips
        filters={state.filters}
        settings={state}
        players={players}
        positionName={positionName}
        folded={!wide}
        dispatch={dispatch}
      />
      {visible.length === 0 ? (
        <NoMatches dispatch={dispatch} />
      ) : (
        <List key={fontLoads} {...listProps} />
      )}
    </section>
  );
};

export const ListView = (props: ListViewProps): JSX.Element => {
  const { state, players, collator, positionName, wide, dispatch } = props;
  const { columns, automatic, picker } = useColumns(state, players, wide);
  const form = (
    <>
      <FilterSets sets={state.filterSets ?? []} dispatch={dispatch} />
      <FilterForm
        players={players}
        collator={collator}
        positionName={positionName}
        filters={state.filters}
        myTeamId={state.myTeamId}
        curves={state.curves}
        showPotential={state.showPotential}
        settings={state}
        currency={shownCurrency(state)}
        columns={columns}
        automaticColumns={automatic}
        tieOrder={state.tieOrder ?? TIE_RULES}
        signing={state}
        dispatch={dispatch}
      />
    </>
  );
  return (
    <div className={wide ? "list-layout wide" : "list-layout"}>
      {wide ? (
        <aside className="filter-panel" aria-labelledby="filters-title">
          <h2 id="filters-title">{TEXT.filters}</h2>
          {form}
        </aside>
      ) : null}
      <ListResults {...props} form={form} columns={columns} automatic={automatic} picker={picker} />
    </div>
  );
};
