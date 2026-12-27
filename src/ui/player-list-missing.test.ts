import { describe, expect, it } from "vitest";
import { OUTSIDE_ELEVEN } from "../logic/roles.ts";
import { SORTABLE_KEYS } from "../logic/sort-players.ts";
import { testPlayer } from "../logic/test-support/player-fixtures.ts";
import { columnLabel, columnText } from "./player-list.tsx";
import { FLAG_LABELS, TEXT } from "./text.ts";

describe("a missing value in the list", () => {
  it("shows a dash in every kind of column, a zero as a zero", () => {
    const player = testPlayer({
      goals: null,
      assists: 0,
      price: null,
      leagueName: null,
      peak: null,
    });
    expect(columnText(player, "goals", null)).toBe("–");
    expect(columnText(player, "assists", null)).toBe("0");
    expect(columnText(player, "price", null)).toBe("–");
    expect(columnText(player, "leagueName", null)).toBe("–");
    expect(columnText(player, "peak", null)).toBe("–");
    expect(columnText(player, "positionPeak", null)).toBe("–");

    // A player outside the club has no state, role or target.
    for (const key of ["squadState", "role", "target", "peakTarget"] as const) {
      expect(columnText(player, key, null)).toBe("–");
    }
    expect(columnText(testPlayer({ squadState: "toSell", roleName: "3. ST" }), "role", null)).toBe(
      "3. ST",
    );
    // The slot in the best eleven by the name the localized player carries (owner, 2026-11-14).
    expect(
      columnText(testPlayer({ bestEleven: 2, bestElevenName: "CPS" }), "bestEleven", null),
    ).toBe("CPS");
    expect(columnText(testPlayer({ bestEleven: OUTSIDE_ELEVEN }), "bestEleven", null)).toBe(
      "poza jedenastką",
    );
    expect(columnText(player, "bestEleven", null)).toBe("–");
    expect(columnLabel("bestEleven")).toBe(TEXT.columns.bestEleven);
  });
});

describe("a yes / no value in the list", () => {
  it("reads yes or no under the filter's name, a dash where a career does not tell", () => {
    const player = testPlayer({
      traits: ["leadership"],
      loanedFromId: null,
      clubWillSell: null,
      clubWillLoan: null,
    });
    expect(columnLabel("leadership")).toBe(FLAG_LABELS.leadership);
    expect(columnText(player, "leadership", null)).toBe("tak");
    expect(columnText(player, "diver", null)).toBe("nie");
    expect(columnText(player, "loaned", null)).toBe("nie");
    expect(columnText(player, "clubWillSell", null)).toBe("–");
    expect(columnText(player, "clubWillLoan", null)).toBe("–");
  });
});

describe("a list's value in the list", () => {
  it("names it as the filter does, not by its code", () => {
    const player = testPlayer({
      positionGroup: "centre-backs",
      preferredFoot: "left",
      developmentType: 3,
      developmentStyle: 2,
    });
    expect(columnText(player, "positionGroup", null)).toBe("Środkowy obrońca");
    expect(columnText(player, "preferredFoot", null)).toBe("lewa");
    expect(columnText(player, "developmentType", null)).toBe("późny");
    expect(columnText(player, "developmentStyle", null)).toBe("dobry");
  });
});

// The slot in the best eleven went out as a column headed by its raw key (owner, 2026-11-14).
describe("a column's heading", () => {
  it("names every column the list offers, never by its key", () => {
    const unnamed = SORTABLE_KEYS.filter((key) => columnLabel(key) === key);
    expect(unnamed).toEqual([]);
  });
});
