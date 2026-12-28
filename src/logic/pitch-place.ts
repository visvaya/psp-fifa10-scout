// Where each player of a formation stands on a vertical pitch: the goalkeeper at the bottom, the
// attack at the top, and each code on its side as seen from behind the own goal. Positions are in
// percentages of the pitch's width and height.
import { sideOf } from "./positions.ts";

export interface PitchPlace {
  /** Percentage from the left edge. */
  readonly x: number;
  /** Percentage from the top edge. */
  readonly y: number;
}

/** Horizontal places by the number of players in one line, evenly spread from the centre. */
const COLUMNS: Readonly<Record<number, readonly number[]>> = {
  1: [50],
  2: [32, 68],
  3: [21, 50, 79],
  4: [14, 38, 62, 86],
  5: [10, 30, 50, 70, 90],
};

/** 0 the goalkeeper, then defence, defensive midfield, midfield, attacking midfield and attack. */
const bandOf = (code: number): number =>
  code === 0 ? 0 : code <= 8 ? 1 : code <= 13 ? 2 : code <= 20 ? 3 : code <= 25 ? 4 : 5;

const SIDES = { left: 0, central: 1, right: 2 } as const;

/** Left side first, then the centre and the right; on a side the widest position comes first. */
const orderInRow = (one: number, other: number): number => {
  const [first, second] = [SIDES[sideOf(one)], SIDES[sideOf(other)]];
  if (first !== second) return first - second;
  return first === SIDES.central ? one - other : other - one;
};

/** The wide midfielders (LWM, RWM) take a line of their own, ahead of a midfield of more than five. */
const isWideMidfielder = (code: number): boolean => code === 14 || code === 20;
const WIDE_LINE = 3.5;
const WIDE_COLUMNS = [14, 86];

const lineOf =
  (codes: readonly number[]) =>
  (code: number): number =>
    isWideMidfielder(code) && codes.filter((other) => bandOf(other) === bandOf(code)).length > 5
      ? WIDE_LINE
      : bandOf(code);

const columnsOf = (count: number): readonly number[] =>
  COLUMNS[count] ?? Array.from({ length: count }, (_, index) => 10 + (80 * index) / (count - 1));

/** The most players side by side, and lines one above another, whose cells stay apart at 360 px. */
const MAX_IN_LINE = 5;
const MAX_LINES = 6;

/** Whether these places are too many for a phone's pitch, so that their cells would overlap. */
export const isCrowded = (places: readonly PitchPlace[]): boolean => {
  const lines = [...new Set(places.map(({ y }) => y))];
  const inLine = (line: number) => places.filter(({ y }) => y === line).length;
  return lines.length > MAX_LINES || lines.some((line) => inLine(line) > MAX_IN_LINE);
};

/** A place for each code of a formation, in the codes' order. */
export const pitchPlaces = (codes: readonly number[]): readonly PitchPlace[] => {
  const places: PitchPlace[] = codes.map(() => ({ x: 50, y: 88 }));
  const lineOfCode = lineOf(codes);
  const bands = [...new Set(codes.map(lineOfCode))].sort((one, other) => one - other);
  for (const [line, band] of bands.entries()) {
    const ordered = codes
      .map((code, slot) => ({ code, slot }))
      .filter(({ code }) => lineOfCode(code) === band)
      .sort((one, other) => orderInRow(one.code, other.code) || one.slot - other.slot);
    const columns = band === WIDE_LINE ? WIDE_COLUMNS : columnsOf(ordered.length);
    const y = bands.length === 1 ? 88 : 88 - (78 * line) / (bands.length - 1);
    ordered.forEach(({ slot }, column) => {
      places[slot] = { x: columns[column] ?? 50, y };
    });
  }
  return places;
};
