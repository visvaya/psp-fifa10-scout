import { describe, expect, it } from "vitest";
import { checkSetName, filterSetsAfter } from "./saved-filters.ts";
import type { FilterSet, FilterSetAction } from "./saved-filters.ts";

const BY_AGE = { key: "age", direction: "ascending" } as const;
const set = (name: string, min = 70): FilterSet => ({
  name,
  filters: { ranges: { overall: { min } } },
  sort: BY_AGE,
});

/** The preferences after an action, with these sets and the filters and sort of `shown`. */
const after = (
  filterSets: readonly FilterSet[],
  action: FilterSetAction,
  { filters, sort }: FilterSet = set(""),
) => filterSetsAfter({ filters, sort, showPotential: false, filterSets }, action, null);

describe("checkSetName", () => {
  const sets = [set("A"), set("B")];

  it("gives the trimmed name when no set has it", () => {
    expect(checkSetName(sets, " C ")).toEqual({ ok: true, name: "C" });
  });

  it("refuses an empty name, and a name a set has", () => {
    expect(checkSetName(sets, "   ")).toEqual({ ok: false, error: "empty" });
    expect(checkSetName(sets, " B")).toEqual({ ok: false, error: "taken" });
  });

  it("lets a renamed set keep its own name, not take another set's", () => {
    expect(checkSetName(sets, "A ", "A")).toEqual({ ok: true, name: "A" });
    expect(checkSetName(sets, "B", "A")).toEqual({ ok: false, error: "taken" });
  });
});

const savedSet = (sets: readonly FilterSet[], shown: FilterSet) =>
  after(sets, { type: "filter-set-saved", name: shown.name }, shown).filterSets;

describe("saving a set", () => {
  it("adds a new set last, its name trimmed", () => {
    expect(savedSet([set("A")], set("  B  "))?.map((each) => each.name)).toEqual(["A", "B"]);
  });

  it("overwrites a set of the same name in its place", () => {
    const sets = savedSet([set("A"), set("B")], set("A", 80));
    expect(sets?.map((each) => each.name)).toEqual(["A", "B"]);
    expect(sets?.[0]?.filters.ranges?.overall).toEqual({ min: 80 });
  });

  it("saves nothing without a name", () => {
    const sets = [set("A")];
    expect(savedSet(sets, set("   "))).toBe(sets);
  });
});

const renamedSet = (sets: readonly FilterSet[], from: string, to: string) =>
  after(sets, { type: "filter-set-renamed", from, to }).filterSets;

describe("renaming a set", () => {
  it("renames a set in its place", () => {
    expect(renamedSet([set("A"), set("B")], "A", " C ")?.map((each) => each.name)).toEqual([
      "C",
      "B",
    ]);
  });

  it("refuses an empty name or one another set has", () => {
    const sets = [set("A"), set("B")];
    expect(renamedSet(sets, "A", " ")).toBe(sets);
    expect(renamedSet(sets, "A", "B")).toBe(sets);
  });
});

describe("deleting a set", () => {
  it("deletes a set by name", () => {
    const { filterSets } = after([set("A"), set("B")], { type: "filter-set-deleted", name: "A" });
    expect(filterSets).toEqual([set("B")]);
  });
});

const usesPotential = (loaded: FilterSet) =>
  after([loaded], { type: "filter-set-loaded", name: loaded.name }).showPotential;

describe("loading a set", () => {
  it("shows the potential for a set that filters or sorts by a value of it", () => {
    expect(usesPotential(set("A"))).toBe(false);
    expect(usesPotential({ ...set("A"), filters: { ranges: { growth: undefined } } })).toBe(false);
    expect(usesPotential({ ...set("A"), filters: { ranges: { growth: { min: 5 } } } })).toBe(true);
    const positionRating = { code: 3, min: 60 };
    expect(usesPotential({ ...set("A"), filters: { positionRating } })).toBe(false);
    expect(
      usesPotential({
        ...set("A"),
        filters: { positionRating: { ...positionRating, peak: { min: 70 } } },
      }),
    ).toBe(true);
    expect(usesPotential({ ...set("A"), filters: { peakAtBest: true } })).toBe(true);
    expect(usesPotential({ ...set("A"), filters: { lists: { peakTarget: [1093] } } })).toBe(true);
    expect(usesPotential({ ...set("A"), sort: { key: "peak", direction: "descending" } })).toBe(
      true,
    );
  });
});

describe("filterSetsAfter", () => {
  it("leaves the preferences alone when the set to load is gone", () => {
    const preferences = { filters: {}, sort: BY_AGE, showPotential: false, filterSets: [set("A")] };
    expect(filterSetsAfter(preferences, { type: "filter-set-loaded", name: "B" }, null)).toBe(
      preferences,
    );
  });
});
