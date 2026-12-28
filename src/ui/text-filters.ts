// The texts of the filter row and panel (filter-quick.tsx, filter-panel.tsx, filter-form.tsx), beside text.ts.
import type { PositionGroup } from "../logic/positions.ts";
import { formatNumber, TEXT } from "./text.ts";

/** The short names of the position groups, as the quick "Pozycja" filter names its chosen values. */
export const POSITION_GROUP_SHORT: Readonly<Record<PositionGroup, string>> = {
  goalkeeper: "BR",
  sweeper: "LIB",
  "wing-backs": "WAH",
  "full-backs": "BO",
  "centre-backs": "ŚO",
  "defensive-midfield": "DP",
  "central-midfield": "ŚP",
  "attacking-midfield": "OP",
  "side-midfield": "BP",
  wingers: "SK",
  forwards: "N",
};

export const FILTER_TEXT = {
  /** The main action of the full filter panel on a phone, with the live count of the shown players. */
  showResults: (value: number): string => `Pokaż ${TEXT.resultCount(value)}`,
  /** The full filter panel's last action on a wide screen. */
  done: "Gotowe",
  /** The search field above the table. */
  searchLabel: "Szukaj zawodnika",
  searchPlaceholder: "Szukaj",
  /** The button that opens the full filter panel, with the number of set filters. */
  moreFilters: (value: number): string =>
    value === 0 ? "Więcej filtrów" : `Więcej filtrów (${String(value)})`,
  /** A filter section's count, read by screen readers. */
  setFiltersCount: (value: number): string => `ustawione filtry: ${String(value)}`,
  /** The quick filters' names and values. */
  positionFilter: "Pozycja",
  peakShort: "Szczyt",
  withoutMyClub: "Bez mojego klubu",
  onlyMyClub: "Tylko mój klub",
  /** A quick range's name with its bounds: "Wiek do 26", "OVR 70 do 80". */
  rangePhrase: (
    label: string,
    range: { readonly min?: number | undefined; readonly max?: number | undefined } | undefined,
  ): string => {
    const { min, max } = range ?? {};
    if (min !== undefined && max !== undefined)
      return `${label} ${formatNumber(min)} do ${formatNumber(max)}`;
    if (min !== undefined) return `${label} od ${formatNumber(min)}`;
    if (max !== undefined) return `${label} do ${formatNumber(max)}`;
    return label;
  },
} as const;
