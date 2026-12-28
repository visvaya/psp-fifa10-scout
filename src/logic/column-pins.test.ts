import { describe, expect, it } from "vitest";
import { fitPins, parsePinnedColumns, withPin } from "./column-pins.ts";
import type { SortKey } from "./sort-players.ts";

describe("parsePinnedColumns", () => {
  it("keeps known columns in their order, the name and strangers left out", () => {
    expect(parsePinnedColumns(["overall", "name", "nonsense", "age", 7, "overall"])).toEqual([
      "overall",
      "age",
    ]);
  });

  it("drops a name, a stranger and a repeat", () => {
    expect(parsePinnedColumns(["overall", "name", "x", 7, null, "overall", "age"])).toEqual([
      "overall",
      "age",
    ]);
  });

  it("keeps at most the newest two pins", () => {
    expect(parsePinnedColumns(["overall", "age", "peak"])).toEqual(["age", "peak"]);
    expect(parsePinnedColumns(["overall", "age", "peak"])).toHaveLength(2);
  });

  it("reads a missing or malformed record as no pins", () => {
    expect(parsePinnedColumns(undefined)).toEqual([]);
    expect(parsePinnedColumns(null)).toEqual([]);
    expect(parsePinnedColumns({ overall: true })).toEqual([]);
    expect(parsePinnedColumns([1, "x"])).toEqual([]);
  });
});

describe("withPin", () => {
  it("pins a column after the ones pinned before", () => {
    expect(withPin([], "overall", true)).toEqual(["overall"]);
    expect(withPin(["overall"], "age", true)).toEqual(["overall", "age"]);
    expect(withPin(["overall"], "overall", true)).toEqual(["overall"]);
  });

  it("drops the oldest pin when a third joins", () => {
    expect(withPin(["overall", "age"], "peak", true)).toEqual(["age", "peak"]);
  });

  it("never pins the name and unpins the column it names", () => {
    expect(withPin(["overall"], "name", true)).toEqual(["overall"]);
    expect(withPin(["overall", "age"], "overall", false)).toEqual(["age"]);
    expect(withPin(["overall"], "age", false)).toEqual(["overall"]);
  });
});

describe("fitPins", () => {
  const widths: Readonly<Record<string, number>> = { overall: 42, potential: 42, price: 88 };
  const room = (width: number, name = 192) => ({
    name,
    width,
    column: (key: SortKey) => widths[key] ?? 0,
  });

  it("keeps the pins while the name and the pins take at most 80 % of the width", () => {
    // 392 px: 80 % is 313.6. 192 + 42 + 42 = 276 fits, both pins stay.
    expect(fitPins(["overall", "potential"], room(392))).toEqual(["overall", "potential"]);
    // Exactly at 80 % it still fits; a pixel narrower and the older pin goes.
    const half = room(400, 200);
    expect(fitPins(["overall", "potential"], { ...half, column: () => 60 })).toEqual([
      "overall",
      "potential",
    ]);
    expect(fitPins(["overall", "potential"], { ...half, width: 399, column: () => 60 })).toEqual([
      "potential",
    ]);
  });

  it("drops the oldest pin when the name and the pins no longer fit", () => {
    // 336 px: 80 % is 268.8. 192 + 42 = 234 fits, 192 + 84 = 276 does not: the older goes.
    expect(fitPins(["overall", "potential"], room(336, 192))).toEqual(["potential"]);
    // 292 px: 80 % is 233.6. 192 + 42 does not fit either.
    expect(fitPins(["overall", "potential"], room(292, 192))).toEqual([]);
  });

  it("stays with the newest two at most, and with nothing before the width is known", () => {
    expect(fitPins(["overall", "potential", "price"], room(4000, 0))).toEqual([
      "potential",
      "price",
    ]);
    expect(fitPins(["overall"], room(0, 0))).toEqual([]);
  });
});
