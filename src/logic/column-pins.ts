// The phone's pinned columns: the stored choice, parsed like the column overrides, and which pins fit
// beside the name on the screen.
import { SORTABLE_KEYS } from "./sort-players.ts";
import type { SortKey } from "./sort-players.ts";

/** At most two pinned columns fit beside the name. */
const MAX_PINS = 2;
/** Name and pins stay within this share of the list's width; past it the oldest pin goes. */
const PIN_SHARE = 0.8;

/** The stored pins: known columns, the always-shown name left out, each once, the newest kept. */
export const parsePinnedColumns = (value: unknown): readonly SortKey[] => {
  if (!Array.isArray(value)) return [];
  const known = value.filter(
    (item): item is SortKey =>
      item !== "name" && SORTABLE_KEYS.some((candidate) => candidate === item),
  );
  return [...new Set(known)].slice(-MAX_PINS);
};

/** The pins after pinning or unpinning a column: a third pin drops the oldest. */
export const withPin = (
  pinned: readonly SortKey[],
  key: SortKey,
  pin: boolean,
): readonly SortKey[] =>
  pin
    ? key === "name" || pinned.includes(key)
      ? pinned
      : [...pinned.slice(-(MAX_PINS - 1)), key]
    : pinned.filter((candidate) => candidate !== key);

/** How wide the name, the columns and the list are, all in the same unit. */
export interface PinRoom {
  readonly name: number;
  readonly width: number;
  readonly column: (key: SortKey) => number;
}

/** The pins that fit beside the name: while they and the name take over PIN_SHARE of the width, the oldest goes. */
export const fitPins = (pinned: readonly SortKey[], room: PinRoom): readonly SortKey[] => {
  if (room.width <= 0) return [];
  const pins = pinned.slice(-MAX_PINS);
  const over = (keys: readonly SortKey[]): boolean =>
    keys.reduce((total, key) => total + room.column(key), room.name) > room.width * PIN_SHARE;
  const start = pins.findIndex((_, index) => !over(pins.slice(index)));
  return start === -1 ? [] : pins.slice(start);
};
