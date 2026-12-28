import { describe, expect, it } from "vitest";
import { PHONE_SORTS, pickerColumns } from "./column-picker.ts";
import { SORTABLE_KEYS } from "./sort-players.ts";
import type { SortKey } from "./sort-players.ts";

const ALL = {
  showPotential: true,
  ratingCode: 5,
  career: true,
  afterSigning: true,
} as const;

describe("pickerColumns", () => {
  it("offers every sortable column with a value now, the always-shown name left out", () => {
    const offered = pickerColumns(ALL);
    expect(offered).toEqual(SORTABLE_KEYS.filter((key) => key !== "name"));
  });

  it("leaves out the columns with nothing to show in this context", () => {
    const plain = { showPotential: false, ratingCode: null, career: false, afterSigning: false };
    const offered = pickerColumns(plain);
    for (const key of ["potential", "positionRating", "price", "transferWage"] as const)
      expect(offered).not.toContain(key);
    expect(offered).toContain("overall");
    expect(offered).toContain("clubName");
  });
});

// Every sort key the old "Sortuj według" list offered stays reachable: as a column of the "Kolumny"
// panel, or in the phone's "Sortuj" list.
describe("reachable sorts", () => {
  it("covers every key of SORTABLE_KEYS", () => {
    const reachable = new Set<SortKey>([
      // The name is always a column, sorted from its heading.
      "name",
      ...pickerColumns(ALL),
      ...PHONE_SORTS.map((sort) => sort.key),
    ]);
    expect(SORTABLE_KEYS.filter((key) => !reachable.has(key))).toEqual([]);
  });

  it("offers in the phone's list only orders a column head does not", () => {
    expect(PHONE_SORTS).toEqual([
      { id: "age:ascending", key: "age", direction: "ascending" },
      { id: "age:descending", key: "age", direction: "descending" },
      { id: "positionCode:ascending", key: "positionCode", direction: "ascending" },
      { id: "positionCode:descending", key: "positionCode", direction: "descending" },
      { id: "clubName:ascending", key: "clubName", direction: "ascending" },
      { id: "clubName:descending", key: "clubName", direction: "descending" },
    ]);
  });
});
