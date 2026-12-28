// Where a column's values and its heading sit: short numbers, ratings and the position plate centred,
// money right, names and words read from the left.
import { isFlagKey } from "../logic/filter-players.ts";
import type { SortKey } from "../logic/sort-players.ts";
import { CHOICE_VALUE_TEXT, isRoleColumn } from "./chip-text.ts";
import type { ChoiceKey } from "./chip-text.ts";

type ColumnAlign = "left" | "center" | "right";

/** Money alone reads from the right edge, its amounts ending where the one above ends. */
const MONEY_COLUMNS: ReadonlySet<string> = new Set(["price", "wage", "transferWage"]);

const isChoiceKey = (key: string): key is ChoiceKey => key in CHOICE_VALUE_TEXT;

/** Names, the lists' named values and yes / no fields read from the left; the rest are numbers. */
const isNumberColumn = (column: SortKey): boolean =>
  !["name", "bestEleven"].includes(column) &&
  !column.endsWith("Name") &&
  ![isChoiceKey, isFlagKey, isRoleColumn].some((isNamed) => isNamed(column));

export const columnAlign = (column: SortKey): ColumnAlign =>
  MONEY_COLUMNS.has(column) ? "right" : isNumberColumn(column) ? "center" : "left";
