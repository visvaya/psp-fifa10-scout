// The filters as the state keeps them: only the active ones, in the order they were added, and the
// ids of those that narrow the list (chips, the count on the button).
import {
  bounded,
  CAREER_FLAG_KEYS,
  CAREER_LIST_KEYS,
  CAREER_RANGE_KEYS,
  CAREER_SORT_KEYS,
  compactRating,
  FLAG_KEYS,
  FORMATION_LIST_KEYS,
  LIST_FIELDS,
  needsShortlist,
  RANGE_KEYS,
} from "./filter-players.ts";
import { inFormation } from "./roles.ts";
import { DEFAULT_SORT } from "./sort-players.ts";
import type { FilterChange, FilterId, Preferences, ScoutFilters } from "./scout-state.ts";

/** The known keys in the order the record holds them: the order filters were added orders the columns. */
export const inRecordOrder = <K extends PropertyKey>(keys: readonly K[], record: object): K[] => {
  const order = Object.keys(record);
  return [...keys].sort((a, b) => order.indexOf(String(a)) - order.indexOf(String(b)));
};

/** The entries of `keys` in `record` whose value passes `keep`, or undefined when none does. */
const pick = <T extends object>(
  record: T | undefined,
  keys: readonly (keyof T)[],
  keep: (value: NonNullable<T[keyof T]>) => boolean,
): Partial<T> | undefined => {
  const kept: Partial<T> = {};
  for (const key of inRecordOrder(keys, record ?? {})) {
    const item = record?.[key];
    if (item !== undefined && item !== null && keep(item)) kept[key] = item;
  }
  return Object.keys(kept).length === 0 ? undefined : kept;
};

const isNonEmpty = (values: readonly unknown[] | undefined): boolean =>
  values !== undefined && values.length > 0;
const isDefined = (value: unknown): boolean => value !== undefined;

/** Each filter that narrows the list, in a fixed order (for chips and the count on the button). */
export const activeFilters = (filters: FilterChange, career = true): readonly FilterId[] => {
  const usable = career ? filters : withoutCareerFilters(filters);
  return [
    ...(usable.text === undefined || usable.text.trim() === "" ? [] : ["text" as const]),
    ...RANGE_KEYS.filter((key) => bounded(usable.ranges?.[key])).map(
      (key) => `ranges.${key}` as const,
    ),
    ...(usable.positionRating === undefined ? [] : ["positionRating" as const]),
    ...LIST_FIELDS.filter((key) => isNonEmpty(usable.lists?.[key])).map(
      (key) => `lists.${key}` as const,
    ),
    ...FLAG_KEYS.filter((key) => isDefined(usable.flags?.[key])).map(
      (key) => `flags.${key}` as const,
    ),
    // The choices as compactFilters keeps them: a club status only when it is not the default.
    ...(["onList", "clubStatus", "myClub"] as const).filter((key) =>
      isDefined(compactFilters(usable)[key]),
    ),
  ];
};

/** Only the active filters, so empty values never linger in state or storage. */
export const compactFilters = (filters: FilterChange): ScoutFilters => {
  const { text, clubStatus, onList, myClub, positionRating, peakAtBest } = filters;
  const ranges = pick(filters.ranges, RANGE_KEYS, bounded);
  const lists = pick(filters.lists, LIST_FIELDS, isNonEmpty);
  // An exclusion means nothing without its list's values.
  const excludedLists = pick(
    filters.excludedLists,
    LIST_FIELDS.filter((key) => lists?.[key] !== undefined),
    (excluded) => excluded,
  );
  const flags = pick(filters.flags, FLAG_KEYS, isDefined);
  return {
    ...(text === undefined || text.trim() === "" ? {} : { text }),
    ...(ranges === undefined ? {} : { ranges }),
    ...(positionRating === undefined ? {} : { positionRating: compactRating(positionRating) }),
    ...(peakAtBest === true ? { peakAtBest } : {}),
    ...(lists === undefined ? {} : { lists }),
    ...(excludedLists === undefined ? {} : { excludedLists }),
    ...(flags === undefined ? {} : { flags }),
    ...(onList === undefined ? {} : { onList }),
    ...(clubStatus === undefined || clubStatus === "available" ? {} : { clubStatus }),
    ...(myClub === undefined ? {} : { myClub }),
  };
};

/** The filters with only the role and target values that a formation of these codes has; none without codes. */
export const withFormationLists = (filters: ScoutFilters, codes: readonly number[]): ScoutFilters =>
  compactFilters({
    ...filters,
    lists: {
      ...filters.lists,
      ...Object.fromEntries(
        FORMATION_LIST_KEYS.map((key) => [
          key,
          filters.lists?.[key]?.filter((value) => inFormation(value, codes)),
        ]),
      ),
    },
  });

/** The filters without one of them. */
export const withoutFilter = (filters: ScoutFilters, id: FilterId): ScoutFilters => {
  const [group, key = ""] = id.split(".");
  if (group === "ranges")
    return compactFilters({ ...filters, ranges: { ...filters.ranges, [key]: undefined } });
  if (group === "lists")
    return compactFilters({ ...filters, lists: { ...filters.lists, [key]: undefined } });
  if (group === "flags")
    return compactFilters({ ...filters, flags: { ...filters.flags, [key]: undefined } });
  return compactFilters({ ...filters, [id]: undefined });
};

/** The position rating filter without its peak range, which needs a career and potential shown. */
export const withoutRatingPeak = (filters: FilterChange): FilterChange => {
  const { positionRating } = filters;
  if (positionRating?.peak === undefined) return filters;
  const { peak: _peak, ...rest } = positionRating;
  return { ...filters, positionRating: rest };
};

/** The filters without what needs a career: without one they do nothing. */
export const withoutCareerFilters = (filters: FilterChange): ScoutFilters =>
  compactFilters({
    ...withoutRatingPeak(filters),
    peakAtBest: undefined,
    clubStatus: undefined,
    myClub: undefined,
    onList: needsShortlist(filters.onList) ? undefined : filters.onList,
    ranges: {
      ...filters.ranges,
      ...Object.fromEntries(CAREER_RANGE_KEYS.map((key) => [key, undefined])),
    },
    flags: {
      ...filters.flags,
      ...Object.fromEntries(CAREER_FLAG_KEYS.map((key) => [key, undefined])),
    },
    lists: {
      ...filters.lists,
      ...Object.fromEntries(CAREER_LIST_KEYS.map((key) => [key, undefined])),
    },
  });

/**
 * The filters and sort without what needs a career: without one they do nothing, so they would leave a
 * chip that does not apply or a sort the list cannot show.
 */
export const withoutCareer = ({ filters, sort }: Pick<Preferences, "filters" | "sort">) => ({
  filters: withoutCareerFilters(filters),
  sort: CAREER_SORT_KEYS.some((key) => key === sort.key) ? DEFAULT_SORT : sort,
});
