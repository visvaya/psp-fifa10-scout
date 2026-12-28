// What the "Kolumny" panel offers: every sortable column with a value now, the name left out (it is in
// every list); and the orders no column head offers, which the phone's "Sortuj" list holds.
import { isKeyAvailable } from "./columns.ts";
import type { KeyContext } from "./columns.ts";
import { SORTABLE_KEYS } from "./sort-players.ts";
import type { SortDirection, SortKey } from "./sort-players.ts";

export const pickerColumns = (context: KeyContext): readonly SortKey[] =>
  SORTABLE_KEYS.filter((key) => key !== "name" && isKeyAvailable(key, context));

/** An order of the phone's "Sortuj" list: a sort key and the direction it sets. */
export interface PhoneSort {
  readonly id: string;
  readonly key: SortKey;
  readonly direction: SortDirection;
}

/** Only what no column head offers: the age, the position and the club, each way. */
export const PHONE_SORTS = [
  { id: "age:ascending", key: "age", direction: "ascending" },
  { id: "age:descending", key: "age", direction: "descending" },
  { id: "positionCode:ascending", key: "positionCode", direction: "ascending" },
  { id: "positionCode:descending", key: "positionCode", direction: "descending" },
  { id: "clubName:ascending", key: "clubName", direction: "ascending" },
  { id: "clubName:descending", key: "clubName", direction: "descending" },
] as const satisfies readonly PhoneSort[];

export type PhoneSortId = (typeof PHONE_SORTS)[number]["id"];
