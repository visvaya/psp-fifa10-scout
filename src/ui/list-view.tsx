import { useDeferredValue, useEffect, useMemo, useState } from "react";
import type { Dispatch, JSX } from "react";
import { effectiveColumns, isKeyAvailable, tableColumns } from "../logic/columns.ts";
import { filterPlayers, peakField, rangedAttributes } from "../logic/filter-players.ts";
import { phoneColumns } from "../logic/phone-columns.ts";
import type { Player } from "../logic/players.ts";
import { effectiveFilters } from "../logic/effective-filters.ts";
import { shownCurrency } from "../logic/currency.ts";
import { activeFilters } from "../logic/filter-changes.ts";
import type { ScoutAction, ScoutState } from "../logic/scout-state.ts";
import { SORTABLE_KEYS, sortPlayers } from "../logic/sort-players.ts";
import type { SortKey } from "../logic/sort-players.ts";
import { watchedIds } from "../logic/watchlist.ts";
import type { WatchEntry } from "../logic/watchlist.ts";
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
import { TEXT } from "./text.ts";
import { useFontLoads } from "./use-font-loads.ts";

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

const SortControls = ({
  state,
  ratingName,
  dispatch,
}: {
  state: ScoutState;
  ratingName: string | null;
  dispatch: Dispatch<ScoutAction>;
}) => (
  <div className="sort-controls">
    <label className="field inline">
      <span>{TEXT.sortBy}</span>
      <select
        value={state.sort.key}
        onChange={(event) => {
          const key = SORTABLE_KEYS.find((item) => item === event.currentTarget.value);
          if (key !== undefined) dispatch({ type: "sort-changed", key });
        }}
      >
        {SORTABLE_KEYS.filter((key) =>
          isKeyAvailable(key, {
            showPotential: state.showPotential,
            ratingCode: state.filters.positionRating?.code ?? null,
            career: state.myTeamId !== null,
            afterSigning: state.afterSigning === true,
          }),
        ).map((key) => (
          <option key={key} value={key}>
            {columnLabel(peakField(key, state.filters.peakAtBest === true), ratingName)}
          </option>
        ))}
      </select>
    </label>
    <button
      type="button"
      className="button"
      onClick={() => {
        dispatch({ type: "sort-changed", key: state.sort.key });
      }}
    >
      {state.sort.direction === "ascending" ? TEXT.sortAscending : TEXT.sortDescending}
    </button>
  </div>
);

const NoMatches = ({ dispatch }: { dispatch: Dispatch<ScoutAction> }) => (
  <div className="empty">
    <p>{TEXT.noMatches}</p>
    <button
      type="button"
      className="button"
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
        });
    const effective = effectiveColumns(automatic, columns, {
      showPotential,
      ratingCode,
      career: myTeamId !== null,
      afterSigning: afterSigning === true,
    });
    return { columns: effective, automatic };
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
  const shownColumns = useMemo(
    () => columns.map((column) => peakField(column, atBest)),
    [columns, atBest],
  );
  const ratingCode = state.filters.positionRating?.code ?? null;
  const ratingName = ratingCode === null ? null : ratingAbbreviation(ratingCode, positionName);
  const List = wide ? PlayerTable : PlayerCards;
  const fontLoads = useFontLoads();
  return { shownColumns, ratingCode, ratingName, List, fontLoads };
};

/** The list's toolbar: the phone's filter button, the sort controls and the result count. */
const ResultsToolbar = (props: {
  readonly state: ScoutState;
  readonly wide: boolean;
  readonly form: JSX.Element;
  readonly ratingName: string | null;
  readonly count: number;
  readonly dispatch: Dispatch<ScoutAction>;
}): JSX.Element => (
  <div className="toolbar">
    {props.wide ? null : <PhoneButton state={props.state} form={props.form} />}
    <SortControls state={props.state} ratingName={props.ratingName} dispatch={props.dispatch} />
    <ResultCount count={props.count} />
  </div>
);

interface ListResultsProps extends ListViewProps {
  readonly form: JSX.Element;
  readonly columns: readonly SortKey[];
}

/** The filtered and sorted list with its toolbar; the filter form opens from it on phones. */
const ListResults = (props: ListResultsProps): JSX.Element => {
  const { state, players, collator, positionName, wide, form, columns, scroll, dispatch } = props;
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
  return (
    <section className="results" aria-labelledby={RESULTS_TITLE_ID}>
      <h2 id={RESULTS_TITLE_ID} className="visually-hidden view-heading" tabIndex={-1}>
        {NAV_TEXT.players}
      </h2>
      <ResultsToolbar
        state={state}
        wide={wide}
        form={form}
        ratingName={ratingName}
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
        <List
          key={fontLoads}
          players={visible}
          allPlayers={players}
          sort={sort}
          columns={shownColumns}
          ratingCode={ratingCode}
          ratingName={ratingName}
          currency={shownCurrency(state)}
          watchedIds={watched}
          alwaysPortraits={state.alwaysPortraits === true}
          initialOffset={initialOffset}
          onScrollOffset={rememberScroll}
          dispatch={dispatch}
        />
      )}
    </section>
  );
};

export const ListView = (props: ListViewProps): JSX.Element => {
  const { state, players, collator, positionName, wide, dispatch } = props;
  const { columns, automatic } = useColumns(state, players, wide);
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
      <ListResults {...props} form={form} columns={columns} />
    </div>
  );
};
