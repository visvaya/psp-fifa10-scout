import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import type { Dispatch, JSX } from "react";
import {
  abbreviationIn,
  activeLanguage,
  collatorFor,
  localizePlayers,
  positionNameIn,
} from "../logic/game-names.ts";
import type { CareerSummary } from "../logic/load-scout.ts";
import type { Player } from "../logic/players.ts";
import type { ProfileMode } from "../logic/player-rating.ts";
import { initialScoutState, scoutReducer } from "../logic/scout-state.ts";
import { needsSignedList, profileModeOf, shownPlayers } from "../logic/signed-list.ts";
import type { ScoutAction, ScoutState } from "../logic/scout-state.ts";
import { ClubPage } from "./club-page.tsx";
import { ListView } from "./list-view.tsx";
import { useListScroll } from "./list-scroll.ts";
import type { ListScroll } from "./list-scroll.ts";
import { Navigation } from "./navigation.tsx";
import { NotesView } from "./notes-view.tsx";
import { OpenCard } from "./open-card.tsx";
import type { PositionNames } from "./position-name.tsx";
import { StartScreen } from "./start-screen.tsx";
import { useAppUpdate } from "./app-update.ts";
import type { UpdatableRegistration } from "./app-update.ts";
import { MessageBox } from "./message-box.tsx";
import { UpdatePrompt } from "./update-prompt.tsx";
import { TopBar } from "./top-bar.tsx";
import { NAV_TEXT } from "./text-navigation.ts";
import { TEXT } from "./text.ts";
import { useMediaQuery, WIDE_QUERY } from "./use-media-query.ts";
import { WatchlistView } from "./watchlist-view.tsx";
import { useCardFocus } from "./use-card-focus.ts";
import { useScoutFiles } from "./use-scout-files.ts";
import { GameImages } from "./game-image.tsx";

/** The players with the names of the active game language, its text order and its position names. */
const useGameNames = (state: ScoutState) => {
  const language = activeLanguage(state, navigator.languages);
  const names = language === null ? null : (state.languages[language] ?? null);
  // The collator only once there are players: it is costly to build (lazy.ts).
  const shown = shownPlayers(state);
  const list = useMemo(() => {
    if (shown === null) return null;
    const collator = collatorFor(language);
    return { players: localizePlayers(shown, names, collator), collator };
  }, [shown, names, language]);
  const positionNames = useMemo(
    (): PositionNames => ({
      short: (code) => positionNameIn(names, code),
      abbreviation: (code) => abbreviationIn(names, code),
      full: (code) => names?.positionNames[code],
    }),
    [names],
  );
  return { language, list, positionNames };
};

/** Stores the preferences once the stored ones were restored. */
const useStoredPreferences = (state: ScoutState, files: ReturnType<typeof useScoutFiles>) => {
  const { ready, savePreferences } = files;
  const {
    filters,
    sort,
    showPotential,
    gameLanguage,
    currency,
    filterSets,
    columns,
    pinnedColumns,
    tieOrder,
    afterSigning,
    transferYears,
    atPeak,
    approximatePortraits,
    alwaysPortraits,
  } = state;
  useEffect(() => {
    // Only after the stored preferences were restored, so defaults never overwrite them.
    if (ready) {
      savePreferences({
        filters,
        sort,
        showPotential,
        ...(gameLanguage === undefined ? {} : { gameLanguage }),
        ...(currency === undefined ? {} : { currency }),
        ...(filterSets === undefined ? {} : { filterSets }),
        ...(columns === undefined ? {} : { columns }),
        ...(pinnedColumns === undefined ? {} : { pinnedColumns }),
        ...(tieOrder === undefined ? {} : { tieOrder }),
        ...(afterSigning === undefined ? {} : { afterSigning }),
        ...(transferYears === undefined ? {} : { transferYears }),
        ...(atPeak === undefined ? {} : { atPeak }),
        ...(approximatePortraits === undefined ? {} : { approximatePortraits }),
        ...(alwaysPortraits === undefined ? {} : { alwaysPortraits }),
      });
    }
  }, [
    ready,
    savePreferences,
    filters,
    sort,
    showPotential,
    gameLanguage,
    currency,
    filterSets,
    columns,
    pinnedColumns,
    tieOrder,
    afterSigning,
    transferYears,
    atPeak,
    approximatePortraits,
    alwaysPortraits,
  ]);
};

/** Stores the preferences, the languages read, the watchlist and the notes, once the stored ones were restored. */
const useStoredState = (state: ScoutState, files: ReturnType<typeof useScoutFiles>) => {
  const { ready, saveLanguages, saveWatchlist, saveNotes } = files;
  const { languages, watchlist, watchlistEdited, notes, notesEdited } = state;
  useStoredPreferences(state, files);

  useEffect(() => {
    if (ready) saveLanguages(languages);
  }, [ready, saveLanguages, languages]);

  useEffect(() => {
    // Only a list the user changed: one the store holds but the app cannot read stays as it is.
    if (ready && watchlistEdited) saveWatchlist(watchlist);
  }, [ready, saveWatchlist, watchlist, watchlistEdited]);

  useEffect(() => {
    if (ready && notesEdited) saveNotes(notes);
  }, [ready, saveNotes, notes, notesEdited]);
};

/** A region that is always there, so a screen reader hears the notice when it appears. */
const StorageNotice = ({ failed }: { failed: boolean }) => (
  <output className="storage-notice">
    {failed ? (
      <MessageBox kind="warn" inline>
        <span>{TEXT.storageFailed}</span>
      </MessageBox>
    ) : null}
  </output>
);

/** Asks the worker for the list after signing once the setting wants it and nothing asked yet. */
const useSignedList = (state: ScoutState, requestSigned: (mode: ProfileMode) => void) => {
  const wanted = needsSignedList(state);
  const { afterSigning, atPeak } = profileModeOf(state);
  const mode = useMemo(() => ({ afterSigning, atPeak }), [afterSigning, atPeak]);
  useEffect(() => {
    if (wanted) requestSigned(mode);
  }, [wanted, mode, requestSigned]);
};

type GameList = NonNullable<ReturnType<typeof useGameNames>["list"]>;
type ScoutFiles = ReturnType<typeof useScoutFiles>;
type Club = { readonly myTeamId: number; readonly career: CareerSummary };

/** The start screen: the files and their description. */
const StartView = (props: {
  state: ScoutState;
  language: string | null;
  files: ScoutFiles;
  offline: boolean;
  dispatch: Dispatch<ScoutAction>;
}): JSX.Element => (
  <StartScreen
    state={props.state}
    ready={props.files.ready}
    language={props.language}
    onGame={props.files.pickGame}
    onSave={props.files.pickSave}
    onForgetSave={props.files.forgetSave}
    onDownloadSave={props.files.downloadSave}
    onRepair={props.files.requestRepair}
    onLocale={props.files.pickLocale}
    dispatch={props.dispatch}
    offline={props.offline}
  />
);

/** The notes or the wish list: both list players, with the open one marked. */
const rowsView = (
  state: ScoutState,
  players: readonly Player[],
  dispatch: Dispatch<ScoutAction>,
): JSX.Element => {
  const shared = { players, openPlayerId: state.openPlayerId, dispatch };
  return state.view === "notes" ? (
    <NotesView notes={state.notes} {...shared} />
  ) : (
    <WatchlistView
      watchlist={state.watchlist}
      career={state.career !== null}
      showPotential={state.showPotential}
      {...shared}
    />
  );
};

/** The main area: the current view, with the start screen when files are shown or none can yet. */
const GameView = (props: {
  state: ScoutState;
  list: GameList | null;
  positionNames: PositionNames;
  language: string | null;
  files: ScoutFiles;
  offline: boolean;
  wide: boolean;
  scroll: ListScroll;
  club: Club | null;
  filtersOpen: boolean;
  onFiltersOpen: (open: boolean) => void;
  dispatch: Dispatch<ScoutAction>;
}): JSX.Element => {
  if (props.state.view === "list" && props.list !== null)
    return (
      <ListView
        state={props.state}
        players={props.list.players}
        collator={props.list.collator}
        positionName={props.positionNames.short}
        wide={props.wide}
        scroll={props.scroll}
        filtersOpen={props.filtersOpen}
        onFiltersOpen={props.onFiltersOpen}
        dispatch={props.dispatch}
      />
    );
  if ((props.state.view === "notes" || props.state.view === "watchlist") && props.list !== null)
    return rowsView(props.state, props.list.players, props.dispatch);
  if (props.state.view === "club" && props.list !== null && props.club !== null)
    return (
      <ClubPage
        state={props.state}
        list={props.list}
        club={props.club}
        positionName={props.positionNames.short}
        dispatch={props.dispatch}
      />
    );
  return (
    <StartView
      state={props.state}
      language={props.language}
      files={props.files}
      offline={props.offline}
      dispatch={props.dispatch}
    />
  );
};

/** The messages under the bar: a new version, and a storage that failed. */
const Notices = (props: {
  update: ReturnType<typeof useAppUpdate>;
  storageFailed: boolean;
}): JSX.Element => (
  <>
    <UpdatePrompt
      status={props.update.status}
      install={props.update.install}
      dismiss={props.update.dismiss}
    />
    <StorageNotice failed={props.storageFailed} />
  </>
);

/** The layers over the view: the open card, the filter panel, and whether the page scrolls there. */
const frameLayers = (
  state: ScoutState,
  wide: boolean,
  list: GameList | null,
  filtersOpen: boolean,
) => {
  const showingCard = list?.players.some(({ id }) => id === state.openPlayerId) ?? false;
  const listShown = state.view === "list" && list !== null;
  const filtersLayer = filtersOpen && listShown;
  const covered = !wide && (showingCard || filtersLayer);
  const scrollPage = listShown && !showingCard && !filtersLayer;
  return { showingCard, listShown, covered, scrollPage };
};

/** The link before the bar that moves the keyboard past it to the list. */
const SkipLink = (): JSX.Element => (
  <a className="skip-link" href="#players-list">
    {NAV_TEXT.skipToPlayers}
  </a>
);

/** The page frame: the bar, the notices, the view with the card beside it, and on a phone the tab bar. */
const AppFrame = (props: {
  state: ScoutState;
  dispatch: Dispatch<ScoutAction>;
  update: ReturnType<typeof useAppUpdate>;
  files: ScoutFiles;
  list: GameList | null;
  positionNames: PositionNames;
  language: string | null;
  wide: boolean;
  scroll: ListScroll;
  club: Club | null;
  filtersOpen: boolean;
  onFiltersOpen: (open: boolean) => void;
  navigation: JSX.Element | null;
}): JSX.Element => {
  const { state, wide, filtersOpen, onFiltersOpen, dispatch } = props;
  const frame = frameLayers(state, wide, props.list, filtersOpen);
  useCardFocus(state.openPlayerId, wide);
  return (
    <GameImages pack={state.graphics} approximate={state.approximatePortraits === true}>
      <div className={frame.scrollPage ? "app list-page" : "app"}>
        {frame.listShown && !frame.covered ? <SkipLink /> : null}
        {/* On a phone the card and the filters fill the screen above the tabs. */}
        {frame.covered ? null : (
          <TopBar update={props.update} navigation={wide ? props.navigation : null} />
        )}
        <Notices update={props.update} storageFailed={props.files.storageFailed} />
        <div className="workspace">
          <main className="main" inert={!wide && frame.showingCard ? true : undefined}>
            <GameView
              state={state}
              list={props.list}
              positionNames={props.positionNames}
              language={props.language}
              files={props.files}
              offline={!props.update.unregistered}
              wide={wide}
              scroll={props.scroll}
              club={props.club}
              filtersOpen={filtersOpen}
              onFiltersOpen={onFiltersOpen}
              dispatch={dispatch}
            />
          </main>
          <OpenCard
            state={state}
            players={props.list?.players}
            names={props.positionNames}
            wide={wide}
            dispatch={dispatch}
          />
        </div>
        {wide ? null : props.navigation}
      </div>
    </GameImages>
  );
};

/** Moves the keyboard to the new view's heading, not on the first render. */
const useViewHeadingFocus = (view: ScoutState["view"]): void => {
  const previousView = useRef(view);
  useEffect(() => {
    if (previousView.current === view) return;
    previousView.current = view;
    const active = document.activeElement;
    const lost = active === null || active === document.body || !active.isConnected;
    if (!lost && active.closest("nav") === null) return;
    document.querySelector<HTMLElement>("main .view-heading")?.focus();
  }, [view]);
};

/** registering: the service worker's registration, null where none is made (main.tsx). */
export const App = (props: { registering: Promise<UpdatableRegistration> | null }): JSX.Element => {
  const [state, dispatch] = useReducer(scoutReducer, initialScoutState);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const files = useScoutFiles(dispatch);
  const wide = useMediaQuery(WIDE_QUERY);
  // The card and the filter panel stand in one place: opening either closes the other.
  const appDispatch = useCallback((action: ScoutAction) => {
    if (action.type === "player-opened") setFiltersOpen(false);
    dispatch(action);
  }, []);
  const showFilters = useCallback((open: boolean) => {
    if (open) dispatch({ type: "player-closed" });
    setFiltersOpen(open);
  }, []);
  const { language, list, positionNames } = useGameNames(state);
  const update = useAppUpdate(props.registering);
  const listScroll = useListScroll();
  useStoredState(state, files);
  useSignedList(state, files.requestSigned);
  useViewHeadingFocus(state.view);
  const club: Club | null =
    state.myTeamId !== null && state.career !== null && state.career.formations.length > 0
      ? { myTeamId: state.myTeamId, career: state.career }
      : null;
  const navigation =
    list === null ? null : (
      <Navigation view={state.view} career={club !== null} wide={wide} dispatch={appDispatch} />
    );

  return (
    <AppFrame
      state={state}
      dispatch={appDispatch}
      update={update}
      files={files}
      list={list}
      positionNames={positionNames}
      language={language}
      wide={wide}
      scroll={listScroll}
      club={club}
      filtersOpen={filtersOpen}
      onFiltersOpen={showFilters}
      navigation={navigation}
    />
  );
};
