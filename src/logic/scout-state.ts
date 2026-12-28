// The app state as a reducer with pure transitions, and the pure view helpers the screens share.
import type { CurrencyCode } from "../data/career-save.ts";
import type { GraphicsPack } from "../data/game-graphics.ts";
import { currencyChosen, withChangedMoneyFilters, withShownCurrency } from "./currency.ts";
import { isRangeKey, peakField } from "./filter-players.ts";
import type { FlagKey, ListKey, PlayerFilters, RangeKey } from "./filter-players.ts";
import { mergeGameLanguages } from "./game-names.ts";
import type { GameLanguages } from "./game-names.ts";
import type { CareerSummary, LoadError, LoadPhase } from "./load-scout.ts";
import type { Curves } from "./overall-rating.ts";
import type { Player } from "./players.ts";
import { DEFAULT_SORT, nextDirection, POTENTIAL_KEYS, RATING_SORT_KEYS } from "./sort-players.ts";
import type { SortDirection, SortKey } from "./sort-players.ts";
import { filterSetsAfter } from "./saved-filters.ts";
import { withUndo } from "./undo.ts";
import {
  compactFilters,
  withFormationLists,
  withoutCareer,
  withoutFilter,
  withoutRatingPeak,
} from "./filter-changes.ts";
import { columnReducer, isColumnAction } from "./column-preference.ts";
import type { ColumnAction, ColumnPreference } from "./column-preference.ts";
import { isNoteAction, notesReducer } from "./player-notes.ts";
import type { NoteAction, PlayerNote } from "./player-notes.ts";
import { isWatchlistAction, watchlistReducer } from "./watchlist.ts";
import type { WatchEntry, WatchlistAction } from "./watchlist.ts";
import type { UndoAction, UndoStep } from "./undo.ts";
import type { FilterSet, FilterSetAction } from "./saved-filters.ts";
import type { TieRule } from "./best-peak.ts";
import { tieOrderAfter, tieOrderChosen, tiesBroken } from "./tie-order.ts";
import type { TieOrderAction } from "./tie-order.ts";
import {
  isSigningAction,
  signingPreferenceOf,
  signingReducer,
  withoutProfiles,
  withTransferWageShown,
  withSignedList,
} from "./signed-list.ts";
import type { SigningAction, SigningPreference, SigningState } from "./signed-list.ts";
import { isRepairAction, repairAfterFailure, repairReducer } from "./repair-state.ts";
import type { RepairAction, RepairState } from "./repair-state.ts";

/** The user's club in the list: unset shows it with everyone, "hide" leaves it out, "only" keeps it alone. */
export type MyClub = "hide" | "only";

/** The filters as the user sets them; "my club" becomes a club id only with a career. */
export type ScoutFilters = Omit<PlayerFilters, "excludeTeamId" | "onlyTeamId"> & {
  readonly myClub?: MyClub;
};
type FilterKey = keyof ScoutFilters;
/** A change to some filters; undefined clears one. */
export type FilterChange = { readonly [K in FilterKey]?: ScoutFilters[K] | undefined };
/** One filter as the chips show it: a top-level key, or one entry of the ranges, lists or flags. */
export type FilterId =
  | "text"
  | "onList"
  | "clubStatus"
  | "myClub"
  | "positionRating"
  | `ranges.${RangeKey}`
  | `lists.${ListKey}`
  | `flags.${FlagKey}`;

export interface ScoutSort {
  readonly key: SortKey;
  readonly direction: SortDirection;
}

/** The screens of the app: the start files, the player list, the notes, the wish lists and the club. */
export type ScoutView = "start" | "list" | "notes" | "watchlist" | "club";

export interface Preferences extends SigningPreference {
  readonly filters: ScoutFilters;
  readonly sort: ScoutSort;
  /** Potential, growth room and their filters and sort show only when the user asks. */
  readonly showPotential: boolean;
  /** The game language of club, league and country names; null the fifa.db names, unset the browser's. */
  readonly gameLanguage?: string | null;
  /** The currency money shows in; unset the career's. */
  readonly currency?: CurrencyCode;
  /** Filters and sort saved under a name; unset as none. */
  readonly filterSets?: readonly FilterSet[];
  /** A view setting, kept out of the filters, the sets and undo; unset as none. */
  readonly columns?: ColumnPreference;
  /** The order of the best peak tie rules (tie-order.ts); unset as the default. */
  readonly tieOrder?: readonly TieRule[];
  /** A lookalike's portrait for a player the game has none of (roadmap 110); unset as off. */
  readonly approximatePortraits?: true;
  /** Portraits in the phone rows also beside further columns (roadmap 117); unset as off. */
  readonly alwaysPortraits?: true;
}

export type ScoutError =
  | LoadError
  | { readonly stage: "save" | "locale"; readonly kind: "missing-file" };

export interface ScoutState extends Preferences, SigningState {
  /** The states before the user's last changes, newest first (undo.ts). */
  readonly undo: readonly UndoStep[];
  readonly players: readonly Player[] | null;
  readonly myTeamId: number | null;
  readonly career: CareerSummary | null;
  /** The loaded game's development curves; empty before a game loads. */
  readonly curves: Curves;
  readonly loading: {
    readonly requestId: number;
    readonly phase: LoadPhase;
    /** The stored game loads on start; it opens the list, while a picked file stays on the start view. */
    readonly restored: boolean;
    /** The game file's name; null for a stored game saved without one, unset keeps the current. */
    readonly gameName?: string | null;
  } | null;
  /** The name of the loaded game file, null when unknown. */
  readonly gameName: string | null;
  readonly error: ScoutError | null;
  /** The app keeps a career save the players shown do not use (load-memory.ts). */
  readonly unusedSave: boolean;
  readonly view: ScoutView;
  readonly openPlayerId: number | null;
  /** The names of each game language read so far. */
  readonly languages: GameLanguages;
  /** The user's own watchlist, kept apart from the preferences and from undo. */
  readonly watchlist: readonly WatchEntry[];
  /** The user changed the list since it was restored; only then is it saved. */
  readonly watchlistEdited: boolean;
  /** The user's notes on players, kept apart from the list, the preferences and undo. */
  readonly notes: readonly PlayerNote[];
  /** The user changed the notes since they were restored; only then are they saved. */
  readonly notesEdited: boolean;
  /** The game's images, from the store or the latest disc image loaded; null without any. */
  readonly graphics: GraphicsPack | null;
  /** The repair of the loaded career's stuck season: the picked player and its building, save or failure. */
  readonly repair: RepairState;
}

type ViewState = Pick<ScoutState, "players" | "myTeamId" | "career">;
/**
 * The view that can show with these players and career: the club only with a career's formations; the
 * list stands in for it when a load takes the career away.
 */
const settledView = (view: ScoutView, state: ViewState): ScoutView => {
  if (state.players === null) return "start";
  const hasClub =
    state.myTeamId !== null && state.career !== null && state.career.formations.length > 0;
  return view === "club" && !hasClub ? "list" : view;
};

/** Null goes back to the career's currency. */
type CurrencyAction = { readonly type: "currency-chosen"; readonly currency: CurrencyCode | null };
/** The two portrait switches, "Przybliżone portrety" and "Zawsze pokazuj portrety". */
export type PortraitSetting = "approximatePortraits" | "alwaysPortraits";
type PortraitAction = {
  readonly type: "portraits-chosen";
  readonly setting: PortraitSetting;
  readonly on: boolean;
};
/** The actions of the view settings with a reducer of their own. */
type ViewAction = CurrencyAction | TieOrderAction | PortraitAction;

type LoadAction =
  | {
      readonly type: "load-started";
      readonly requestId: number;
      readonly restored?: true;
      readonly gameName?: string | null;
      /** Why the load before it failed, on a file this one goes without. */
      readonly error?: LoadError;
    }
  | { readonly type: "load-phase"; readonly requestId: number; readonly phase: LoadPhase }
  | {
      readonly type: "load-succeeded";
      readonly requestId: number;
      readonly players: readonly Player[];
      readonly myTeamId: number | null;
      readonly career: CareerSummary | null;
      readonly curves: Curves;
      readonly languages: GameLanguages;
      /** An attached language file's code; it becomes the chosen language. */
      readonly attachedLanguage: string | null;
    }
  | { readonly type: "load-failed"; readonly requestId: number; readonly error: LoadError };

/** Picked files before any load: one is missing, or the save waits for a game. */
type PickAction =
  | { readonly type: "files-incomplete"; readonly stage: "save" | "locale" }
  | {
      readonly type: "unused-save";
      readonly held: boolean;
      /** A save was just taken or forgotten, which answers the complaint that one of its files is missing. */
      readonly answered: boolean;
    };

export type ScoutAction =
  | LoadAction
  | UndoAction
  | PickAction
  | { readonly type: "languages-restored"; readonly languages: GameLanguages }
  /** From the store or a load; null (a load of a bare fifa.db) keeps those shown. */
  | { readonly type: "graphics-loaded"; readonly graphics: GraphicsPack | null }
  | { readonly type: "language-chosen"; readonly language: string | null }
  | ViewAction
  | { readonly type: "view-changed"; readonly view: ScoutState["view"] }
  | { readonly type: "filters-changed"; readonly filters: FilterChange }
  | { readonly type: "filter-removed"; readonly id: FilterId }
  | { readonly type: "potential-shown"; readonly shown: boolean }
  | { readonly type: "filters-reset" }
  /** Filters, sort, columns and the potential switch back to their defaults; files, language and sets kept. */
  | { readonly type: "settings-reset" }
  | { readonly type: "sort-changed"; readonly key: SortKey }
  | { readonly type: "preferences-restored"; readonly preferences: Preferences }
  | FilterSetAction
  | WatchlistAction
  | NoteAction
  | ColumnAction
  | { readonly type: "player-opened"; readonly id: number }
  | { readonly type: "player-closed" }
  | RepairAction
  | SigningAction;

// signed-list.ts, which this module imports, needs it too.
export { DEFAULT_SORT };

export const initialScoutState: ScoutState = {
  undo: [],
  players: null,
  myTeamId: null,
  career: null,
  curves: new Map(),
  gameName: null,
  loading: null,
  error: null,
  unusedSave: false,
  view: "start",
  openPlayerId: null,
  filters: {},
  sort: DEFAULT_SORT,
  showPotential: false,
  languages: {},
  watchlist: [],
  watchlistEdited: false,
  notes: [],
  notesEdited: false,
  graphics: null,
  repair: null,
};
/** Preferences without potential filters and sort when potential is hidden. */
const withPotential = (preferences: Preferences): Preferences => {
  if (preferences.showPotential) return preferences;
  const ranges = {
    ...preferences.filters.ranges,
    ...Object.fromEntries([...POTENTIAL_KEYS].filter(isRangeKey).map((key) => [key, undefined])),
  };
  return {
    ...preferences,
    filters: compactFilters({
      ...withoutRatingPeak(preferences.filters),
      peakAtBest: undefined,
      ranges,
      lists: { ...preferences.filters.lists, peakTarget: undefined },
    }),
    sort: POTENTIAL_KEYS.has(preferences.sort.key) ? DEFAULT_SORT : preferences.sort,
  };
};

/** Preferences whose sort fits the filters: by position rating only while a position is chosen. */
const consistent = (preferences: Preferences): Preferences => {
  const shown = withTransferWageShown(withPotential(preferences));
  return RATING_SORT_KEYS.has(shown.sort.key) && shown.filters.positionRating === undefined
    ? { ...shown, sort: DEFAULT_SORT }
    : shown;
};

const isLoadAction = (action: ScoutAction): action is LoadAction => action.type.startsWith("load-");

/** The stored preferences over the state, made consistent; after a game without a career, without what needs one. */
const withPreferences = (state: ScoutState, preferences: Preferences): ScoutState => {
  const { filters, sort, showPotential, gameLanguage, filterSets, columns, currency, tieOrder } =
    preferences;
  const restored = { filters: compactFilters(filters), sort };
  const fitted =
    state.players !== null && state.myTeamId === null ? withoutCareer(restored) : restored;
  const next = tieOrder === undefined ? state : tieOrderChosen(state, tieOrder);
  return {
    ...next,
    ...consistent({ ...fitted, showPotential, ...signingPreferenceOf(preferences) }),
    ...(gameLanguage === undefined ? {} : { gameLanguage }),
    ...(filterSets === undefined ? {} : { filterSets }),
    ...(columns === undefined ? {} : { columns }),
    ...(currency === undefined ? {} : { currency }),
    ...(preferences.approximatePortraits === true ? { approximatePortraits: true } : {}),
    ...(preferences.alwaysPortraits === true ? { alwaysPortraits: true } : {}),
  };
};

/**
 * A filter set's action; a set loaded without a career leaves out what needs one, and under another
 * formation the slots that formation lacks, the set itself kept.
 */
const withFilterSets = (state: ScoutState, action: FilterSetAction): ScoutState => {
  const { career, myTeamId } = state;
  const next = filterSetsAfter(state, action, career);
  if (action.type !== "filter-set-loaded") return { ...state, ...consistent(next) };
  const fitted =
    myTeamId === null
      ? withoutCareer(next)
      : career && { filters: withFormationLists(next.filters, career.formationCodes) };
  return { ...state, ...consistent({ ...next, ...fitted }) };
};

const isFilterSetAction = (action: ScoutAction): action is FilterSetAction =>
  action.type.startsWith("filter-set-");

const isPickAction = (action: ScoutAction): action is PickAction =>
  action.type === "files-incomplete" || action.type === "unused-save";

const pickReducer = (state: ScoutState, action: PickAction): ScoutState => {
  if (action.type === "files-incomplete")
    return { ...state, error: { stage: action.stage, kind: "missing-file" } };
  const { error } = state;
  const answered = action.answered && error?.stage === "save" && error.kind === "missing-file";
  return { ...state, unusedSave: action.held, error: answered ? null : error };
};

type LoadStartedAction = Extract<LoadAction, { readonly type: "load-started" }>;

const loadStarted = (state: ScoutState, action: LoadStartedAction): ScoutState => {
  const { requestId, restored, gameName, error } = action;
  const loading = { requestId, phase: "game" as const, restored: restored === true };
  const named = gameName === undefined ? loading : { ...loading, gameName };
  return { ...state, loading: named, error: error ?? null, repair: null };
};

/** A failure reported with no load running is a gone worker: a repair being built has failed. */
const failedWithoutLoad = (state: ScoutState, action: LoadAction): ScoutState =>
  action.type === "load-failed" && state.loading === null ? repairAfterFailure(state) : state;

const loadReducer = (state: ScoutState, action: LoadAction): ScoutState => {
  if (action.type === "load-started") return loadStarted(state, action);
  const failed = failedWithoutLoad(state, action);
  if (failed !== state) return failed;
  const { loading } = state;
  if (loading?.requestId !== action.requestId) return state;
  switch (action.type) {
    case "load-phase":
      return { ...state, loading: { ...loading, phase: action.phase } };
    case "load-succeeded": {
      const loaded: ScoutState = {
        ...state,
        // The load breaks the ties in the default order.
        players: state.tieOrder === undefined ? action.players : tiesBroken(action, state.tieOrder),
        myTeamId: action.myTeamId,
        career: action.career,
        curves: action.curves,
        ...(action.myTeamId === null
          ? withoutCareer(state)
          : {
              filters: withFormationLists(state.filters, action.career?.formationCodes ?? []),
            }),
        gameName: loading.gameName === undefined ? state.gameName : loading.gameName,
        languages: mergeGameLanguages(state.languages, action.languages, action.attachedLanguage),
        ...(action.attachedLanguage === null ? {} : { gameLanguage: action.attachedLanguage }),
        loading: null,
        view: loading.restored ? "list" : state.view,
        openPlayerId: null,
        repair: null,
      };
      return withChangedMoneyFilters(state, {
        ...loaded,
        view: settledView(loaded.view, loaded),
      });
    }
    // Stryker disable next-line StringLiteral: the case falls through to default, so its label changes nothing.
    case "load-failed":
    default:
      return { ...state, loading: null, error: action.error };
  }
};

/** What each reset sets: the filters and sort, or with the potential switch too ("Resetuj", which also drops the columns). */
const RESETS = {
  "filters-reset": { filters: {}, sort: DEFAULT_SORT },
  "settings-reset": { filters: {}, sort: DEFAULT_SORT, showPotential: false },
} as const;

type ResetAction = Extract<ScoutAction, { readonly type: keyof typeof RESETS }>;

const isResetAction = (action: ScoutAction): action is ResetAction => action.type in RESETS;

/**
 * The state after a reset; "Resetuj" also brings the columns back to the automatic choice, the best
 * peak tie rules to their default order, the profiles off and the portraits to the game's.
 * The settings alone are enough for it, so canResetSettings (settings-reset.ts) asks the reset itself.
 */
export const resetState = <
  S extends Pick<ScoutState, "columns" | "tieOrder" | "approximatePortraits" | "alwaysPortraits"> &
    SigningPreference,
>(
  state: S,
  type: ResetAction["type"],
) => {
  const {
    columns: _columns,
    tieOrder: _tieOrder,
    approximatePortraits: _portraits,
    alwaysPortraits: _always,
    ...kept
  } = withoutProfiles(state);
  return { ...(type === "settings-reset" ? kept : state), ...RESETS[type] };
};

const changes = (
  state: ScoutState,
  action: Exclude<
    ScoutAction,
    | UndoAction
    | WatchlistAction
    | NoteAction
    | ColumnAction
    | ViewAction
    | SigningAction
    | RepairAction
    | { readonly type: "graphics-loaded" }
  >,
): ScoutState => {
  if (isLoadAction(action)) return loadReducer(state, action);
  if (isPickAction(action)) return pickReducer(state, action);
  if (isFilterSetAction(action)) return withFilterSets(state, action);
  if (isResetAction(action)) return tieOrderAfter(state, resetState(state, action.type));
  switch (action.type) {
    case "languages-restored":
      return { ...state, languages: { ...state.languages, ...action.languages } };
    case "language-chosen":
      return { ...state, gameLanguage: action.language };
    case "view-changed":
      return { ...state, view: settledView(action.view, state), openPlayerId: null };
    case "filters-changed":
      return {
        ...state,
        ...consistent({
          ...state,
          filters: compactFilters({ ...state.filters, ...action.filters }),
        }),
      };
    case "filter-removed":
      return {
        ...state,
        ...consistent({ ...state, filters: withoutFilter(state.filters, action.id) }),
      };
    case "potential-shown":
      return { ...state, ...consistent({ ...state, showPotential: action.shown }) };
    case "sort-changed": {
      // A best-peak column sorts the stored peak: the list maps it back by the filters' mode.
      const key = peakField(action.key, false);
      return { ...state, sort: { key, direction: nextDirection(state.sort, key) } };
    }
    case "preferences-restored":
      return withPreferences(state, action.preferences);

    case "player-opened":
      return { ...state, openPlayerId: action.id };
    // Stryker disable next-line StringLiteral: the case falls through to default, so its label changes nothing.
    case "player-closed":
    default:
      return { ...state, openPlayerId: null };
  }
};

/** One action's change, with the players priced in the shown currency. */
const reduced = (state: ScoutState, action: Exclude<ScoutAction, UndoAction>): ScoutState => {
  if (isWatchlistAction(action)) return watchlistReducer(state, action);
  if (isNoteAction(action)) return notesReducer(state, action);
  if (isSigningAction(action)) return signingReducer(state, action);
  if (isRepairAction(action)) return repairReducer(state, action);
  if (action.type === "currency-chosen") return currencyChosen(state, action.currency);
  if (action.type === "graphics-loaded")
    return action.graphics === null ? state : { ...state, graphics: action.graphics };
  if (action.type === "tie-order-chosen") return tieOrderChosen(state, action.order);
  if (action.type === "portraits-chosen") {
    const { [action.setting]: _shown, ...rest } = state;
    return action.on ? { ...rest, [action.setting]: true } : rest;
  }
  const next = isColumnAction(action) ? columnReducer(state, action) : changes(state, action);
  return withShownCurrency(state, next);
};

/** The state after an action, with undo for the user's changes and the list after signing in step. */
export const scoutReducer = withUndo((state, action) =>
  withSignedList(state, reduced(state, action), action),
);

/** The stored game is loading and nothing shows yet: the list skeleton stands in for it. */
export const isRestoring = ({ loading, players }: ScoutState): boolean =>
  loading?.restored === true && players === null;
