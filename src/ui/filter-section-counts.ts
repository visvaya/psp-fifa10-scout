// The set filters each folded section holds, to count them in its head.
import { ATTRIBUTE_NAMES, TRAIT_NAMES } from "../logic/attributes.ts";
import type { TraitName } from "../logic/attributes.ts";
import type { FlagKey, ListKey, RangeKey } from "../logic/filter-players.ts";
import { SEASON_STAT_KEYS } from "../logic/season-stats.ts";
import type { FilterId } from "../logic/scout-state.ts";

/** Traits about character and renown; the other traits describe play. */
export const CHARACTER_TRAITS: readonly TraitName[] = [
  "adaptability",
  "flexibility",
  "inflexible",
  "ambition",
  "highclubidentification",
  "lowclubidentification",
  "hightrainingworkrate",
  "lowtrainingworkrate",
  "lowconcentration",
  "mediadarling",
  "scandalprone",
];
export const PLAY_TRAITS = TRAIT_NAMES.filter((trait) => !CHARACTER_TRAITS.includes(trait));

const ids = (...values: readonly FilterId[]): ReadonlySet<FilterId> => new Set(values);
const ranged = (...keys: readonly RangeKey[]): readonly FilterId[] =>
  keys.map((key): FilterId => `ranges.${key}`);
const listed = (...keys: readonly ListKey[]): readonly FilterId[] =>
  keys.map((key): FilterId => `lists.${key}`);
const flagged = (...keys: readonly FlagKey[]): readonly FilterId[] =>
  keys.map((key): FilterId => `flags.${key}`);

export const SECTION_IDS = {
  basic: ids(
    "text",
    ...listed("positionGroup", "positionCode", "preferredFoot"),
    ...ranged("weakFoot", "age", "overall"),
    "onList",
  ),
  development: ids(
    "positionRating",
    ...ranged("potential", "growth", "peak", "peakGain", "learningSpeed"),
    ...listed("developmentType", "developmentStyle"),
  ),
  physique: ids(...ranged("height", "weight"), ...listed("bodyType")),
  attributes: new Set<FilterId>(ranged(...ATTRIBUTE_NAMES)),
  traits: new Set<FilterId>(flagged(...PLAY_TRAITS)),
  character: ids(
    ...flagged(...CHARACTER_TRAITS),
    ...ranged("internationalReputation", "retirementAge"),
    "flags.retiring",
  ),
  club: ids(
    ...listed("leagueId", "clubId", "nationalityId"),
    ...ranged("clubRating", "clubStars", "leaguePrestige", "clubPrestige"),
    "flags.nationalTeam",
    "clubStatus",
    "myClub",
  ),
  transfer: ids(
    ...ranged("price", "wage", "transferWage", "contractEndYear", "contractYearsLeft"),
    ...flagged("transferListed", "loanListed", "loaned", "clubWillSell", "clubWillLoan"),
  ),
  season: ids(
    ...listed("role", "squadState", "target", "peakTarget", "bestEleven"),
    ...ranged("form", "morale", ...SEASON_STAT_KEYS, "injuryDays", "levelUpXp", "levelUpPoints"),
  ),
} as const;

export const countIn = (active: readonly FilterId[], section: ReadonlySet<FilterId>): number =>
  active.filter((id) => section.has(id)).length;
