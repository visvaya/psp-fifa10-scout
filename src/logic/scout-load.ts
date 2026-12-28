// Loading the game and the career save, and the view that fits the loaded players: the load actions
// and their reducer, apart from the rest of the state so each stays one job.
import { withChangedMoneyFilters } from "./currency.ts";
import { mergeGameLanguages } from "./game-names.ts";
import type { GameLanguages } from "./game-names.ts";
import type { CareerSummary, LoadError, LoadPhase } from "./load-scout.ts";
import type { Curves } from "./overall-rating.ts";
import type { Player } from "./players.ts";
import { repairAfterFailure } from "./repair-state.ts";
import type { ScoutAction, ScoutState, ScoutView } from "./scout-state.ts";
import { tiesBroken } from "./tie-order.ts";
import { withFormationLists, withoutCareer } from "./filter-changes.ts";

type ViewState = Pick<ScoutState, "players" | "myTeamId" | "career">;
/**
 * The view that can show with these players and career: the club only with a career's formations; the
 * list stands in for it when a load takes the career away.
 */
export const settledView = (view: ScoutView, state: ViewState): ScoutView => {
  if (state.players === null) return "start";
  const hasClub =
    state.myTeamId !== null && state.career !== null && state.career.formations.length > 0;
  return view === "club" && !hasClub ? "list" : view;
};

export type LoadAction =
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

export const isLoadAction = (action: ScoutAction): action is LoadAction =>
  action.type.startsWith("load-");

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

export const loadReducer = (state: ScoutState, action: LoadAction): ScoutState => {
  if (action.type === "load-started") return loadStarted(state, action);
  const failed = failedWithoutLoad(state, action);
  if (failed !== state) return failed;
  const { loading } = state;
  if (loading?.requestId !== action.requestId) return state;
  if (action.type === "load-failed") return { ...state, loading: null, error: action.error };
  if (action.type === "load-phase")
    return { ...state, loading: { ...loading, phase: action.phase } };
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
};
