// Filter sets: the current filters and sort saved under a name, to load again later ("tanie perełki na
// LO"). Names are unique: saving under a taken name overwrites that set.
import type { CurrencyCode } from "../data/career-save.ts";
import { moneyFiltersIn, shownCurrency } from "./currency.ts";
import type { CareerSummary } from "./load-scout.ts";
import type { Preferences, ScoutFilters, ScoutSort } from "./scout-state.ts";
import { POTENTIAL_KEYS } from "./sort-players.ts";

export interface FilterSet {
  readonly name: string;
  readonly filters: ScoutFilters;
  readonly sort: ScoutSort;
  /** The currency of its money bounds; unset (saved before the choice existed) the career's. */
  readonly currency?: CurrencyCode;
}

export type SetNameCheck =
  | { readonly ok: true; readonly name: string }
  | { readonly ok: false; readonly error: "empty" | "taken" };

/** A set's name, trimmed: not empty, and not another set's (the renamed set, `from`, keeps its own). */
export const checkSetName = (
  sets: readonly FilterSet[],
  name: string,
  from?: string,
): SetNameCheck => {
  const trimmed = name.trim();
  if (trimmed === "") return { ok: false, error: "empty" };
  return sets.some((each) => each.name === trimmed && each.name !== from)
    ? { ok: false, error: "taken" }
    : { ok: true, name: trimmed };
};

/** The sets with this one saved under its trimmed name: in place of a set of that name, else last. */
export const savedSet = (sets: readonly FilterSet[], set: FilterSet): readonly FilterSet[] => {
  const check = checkSetName(sets, set.name);
  if (!check.ok && check.error === "empty") return sets;
  const named = { ...set, name: set.name.trim() };
  // A taken name is no error here: saving under it overwrites that set.
  return check.ok
    ? [...sets, named]
    : sets.map((each) => (each.name === named.name ? named : each));
};

/** The sets with one renamed in its place; an empty name or another set's name changes nothing. */
export const renamedSet = (
  sets: readonly FilterSet[],
  from: string,
  to: string,
): readonly FilterSet[] => {
  const check = checkSetName(sets, to, from);
  if (!check.ok) return sets;
  return sets.map((each) => (each.name === from ? { ...each, name: check.name } : each));
};

export const withoutSet = (sets: readonly FilterSet[], name: string): readonly FilterSet[] =>
  sets.filter((each) => each.name !== name);

/** The set filters or sorts by a value that shows only with the potential. */
export const usesPotential = ({ filters, sort }: FilterSet): boolean =>
  POTENTIAL_KEYS.has(sort.key) ||
  filters.lists?.peakTarget !== undefined ||
  filters.positionRating?.peak !== undefined ||
  filters.peakAtBest === true ||
  Object.entries(filters.ranges ?? {}).some(
    ([key, range]) => range !== undefined && [...POTENTIAL_KEYS].some((each) => each === key),
  );

export type FilterSetAction =
  | { readonly type: "filter-set-saved"; readonly name: string }
  | { readonly type: "filter-set-loaded"; readonly name: string }
  | { readonly type: "filter-set-renamed"; readonly from: string; readonly to: string }
  | { readonly type: "filter-set-deleted"; readonly name: string };

/**
 * The preferences after saving, loading, renaming or deleting a set. Loading a set that needs the
 * potential shows it, rather than dropping part of the set. With a career a set records the currency
 * money shows in, and its money bounds load converted to the one shown then.
 */
export const filterSetsAfter = (
  state: Preferences,
  action: FilterSetAction,
  career: Pick<CareerSummary, "currency"> | null,
): Preferences => {
  const sets = state.filterSets ?? [];
  const shown = shownCurrency({ ...state, career });
  if (action.type === "filter-set-saved") {
    const { filters, sort } = state;
    const set = {
      name: action.name,
      filters,
      sort,
      ...(shown === null ? {} : { currency: shown }),
    };
    return { ...state, filterSets: savedSet(sets, set) };
  }
  if (action.type === "filter-set-renamed") {
    return { ...state, filterSets: renamedSet(sets, action.from, action.to) };
  }
  if (action.type === "filter-set-deleted") {
    return { ...state, filterSets: withoutSet(sets, action.name) };
  }
  const set = sets.find((each) => each.name === action.name);
  if (set === undefined) return state;
  const showPotential = state.showPotential || usesPotential(set);
  const filters =
    career === null || shown === null
      ? set.filters
      : moneyFiltersIn(set.filters, set.currency ?? career.currency, shown);
  return { ...state, filters, sort: set.sort, showPotential };
};
