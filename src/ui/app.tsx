import { useEffect, useMemo, useReducer, useRef } from "react";
import type { Dispatch, JSX } from "react";
import {
  abbreviationIn,
  activeLanguage,
  collatorFor,
  localizePlayers,
  positionNameIn,
} from "../logic/game-names.ts";
import { shownCurrency } from "../logic/currency.ts";
import { inClub } from "../logic/filter-players.ts";
import type { CareerSummary } from "../logic/load-scout.ts";
import type { OfferContext } from "../logic/offer.ts";
import type { Player } from "../logic/players.ts";
import type { ProfileMode } from "../logic/player-rating.ts";
import { initialScoutState, scoutReducer } from "../logic/scout-state.ts";
import { needsSignedList, profileModeOf, shownPlayers } from "../logic/signed-list.ts";
import type { ScoutAction, ScoutState } from "../logic/scout-state.ts";
import { ClubView } from "./club-view.tsx";
import { Icon } from "./icon.tsx";
import { useListScroll } from "./list-scroll.ts";
import type { ListScroll } from "./list-scroll.ts";
import { ListView } from "./list-view.tsx";
import { Navigation } from "./navigation.tsx";
import { NotesView } from "./notes-view.tsx";
import { PlayerCard } from "./player-card.tsx";
import type { PositionNames } from "./position-name.tsx";
import { StartScreen } from "./start-screen.tsx";
import { TEXT } from "./text.ts";
import { UPDATE_TEXT } from "./text-update.ts";
import { canCheck, UPDATE_CHECK_ID, useAppUpdate } from "./app-update.ts";
import type { UpdatableRegistration } from "./app-update.ts";
import { Logo } from "./logo.tsx";
import { MessageBox } from "./message-box.tsx";
import { UpdatePrompt } from "./update-prompt.tsx";
import { useMediaQuery, WIDE_QUERY } from "./use-media-query.ts";
import { WatchlistView } from "./watchlist-view.tsx";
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

/**
 * The title, a check for a new version once a worker is registered, and on a wide screen the navigation
 * once the players are loaded.
 */
const TopBar = (props: {
  update: ReturnType<typeof useAppUpdate>;
  navigation: JSX.Element | null;
}): JSX.Element => {
  const { update, navigation } = props;
  return (
    <header className="topbar">
      <div className="brand">
        <Logo />
        <h1>
          <small>{TEXT.appTitleSmall}</small> <b>{TEXT.appTitleLarge}</b>
        </h1>
      </div>
      {update.registered ? (
        <button
          type="button"
          className="button"
          id={UPDATE_CHECK_ID}
          aria-label={UPDATE_TEXT.check}
          title={UPDATE_TEXT.check}
          disabled={!canCheck(update.status)}
          onClick={update.check}
        >
          <Icon name="undo" size={20} />
        </button>
      ) : null}
      {navigation}
    </header>
  );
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

/** The user's side of an offer for a player: none without a career and for his own players. */
const offerFor = ({ myTeamId, career }: ScoutState, player: Player): OfferContext | null =>
  myTeamId !== null && inClub(player, myTeamId) ? null : (career?.offer ?? null);

/** The player as an offer counts him: before the transfer, whatever values the list shows. */
const beforeSigning = ({ players }: ScoutState, player: Player): Player =>
  players?.find((candidate) => candidate.id === player.id) ?? player;

/** Asks the worker for the list after signing once the setting wants it and nothing asked yet. */
const useSignedList = (state: ScoutState, requestSigned: (mode: ProfileMode) => void) => {
  const wanted = needsSignedList(state);
  const { afterSigning, atPeak } = profileModeOf(state);
  const mode = useMemo(() => ({ afterSigning, atPeak }), [afterSigning, atPeak]);
  useEffect(() => {
    if (wanted) requestSigned(mode);
  }, [wanted, mode, requestSigned]);
};

/** The card of the open player, if he is listed. */
const OpenCard = (props: {
  state: ScoutState;
  players: readonly Player[] | undefined;
  names: PositionNames;
  dispatch: Dispatch<ScoutAction>;
}) => {
  const { state, names, dispatch } = props;
  const openPlayer = props.players?.find((player) => player.id === state.openPlayerId);
  return openPlayer === undefined ? null : (
    <PlayerCard
      player={openPlayer}
      names={names}
      career={state.myTeamId !== null}
      currency={shownCurrency(state)}
      curves={state.curves}
      offer={offerFor(state, openPlayer)}
      offerPlayer={beforeSigning(state, openPlayer)}
      profile={profileModeOf(state)}
      showPotential={state.showPotential}
      watched={state.watchlist.some((entry) => entry.playerId === openPlayer.id)}
      note={state.notes.find((note) => note.playerId === openPlayer.id)}
      dispatch={dispatch}
      onClose={() => {
        dispatch({ type: "player-closed" });
      }}
    />
  );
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
  dispatch: Dispatch<ScoutAction>;
}): JSX.Element => {
  const { state, list, positionNames, language, files, offline, wide, scroll, club, dispatch } =
    props;
  if (state.view === "list" && list !== null)
    return (
      <ListView
        state={state}
        players={list.players}
        collator={list.collator}
        positionName={positionNames.short}
        wide={wide}
        scroll={scroll}
        dispatch={dispatch}
      />
    );
  if ((state.view === "notes" || state.view === "watchlist") && list !== null)
    return rowsView(state, list.players, dispatch);
  if (state.view === "club" && list !== null && club !== null)
    return (
      <ClubView
        // Today's players, whatever profile the list shows; no game language changes a player's name.
        players={state.players ?? list.players}
        myTeamId={club.myTeamId}
        career={club.career}
        showPotential={state.showPotential}
        openPlayerId={state.openPlayerId}
        positionName={positionNames.short}
        dispatch={dispatch}
      />
    );
  return (
    <StartView
      state={state}
      language={language}
      files={files}
      offline={offline}
      dispatch={dispatch}
    />
  );
};

/** The page frame: the bar, the notices, the current view and on a phone the tab bar. */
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
  navigation: JSX.Element | null;
}): JSX.Element => (
  <GameImages pack={props.state.graphics} approximate={props.state.approximatePortraits === true}>
    <div className="app">
      <TopBar update={props.update} navigation={props.wide ? props.navigation : null} />
      <UpdatePrompt
        status={props.update.status}
        install={props.update.install}
        dismiss={props.update.dismiss}
      />
      <StorageNotice failed={props.files.storageFailed} />
      <main className="main">
        <GameView
          state={props.state}
          list={props.list}
          positionNames={props.positionNames}
          language={props.language}
          files={props.files}
          offline={!props.update.unregistered}
          wide={props.wide}
          scroll={props.scroll}
          club={props.club}
          dispatch={props.dispatch}
        />
      </main>
      {props.wide ? null : props.navigation}
      <OpenCard
        state={props.state}
        players={props.list?.players}
        names={props.positionNames}
        dispatch={props.dispatch}
      />
    </div>
  </GameImages>
);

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
  const files = useScoutFiles(dispatch);
  const wide = useMediaQuery(WIDE_QUERY);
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
      <Navigation view={state.view} career={club !== null} wide={wide} dispatch={dispatch} />
    );

  return (
    <AppFrame
      state={state}
      dispatch={dispatch}
      update={update}
      files={files}
      list={list}
      positionNames={positionNames}
      language={language}
      wide={wide}
      scroll={listScroll}
      club={club}
      navigation={navigation}
    />
  );
};
