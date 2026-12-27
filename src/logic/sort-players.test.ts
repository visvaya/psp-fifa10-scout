import { describe, expect, it } from "vitest";
import { FLAG_KEYS, RANGE_KEYS } from "./filter-players.ts";
import { nextDirection, ratingValueOf, SORTABLE_KEYS, sortPlayers } from "./sort-players.ts";
import type { SortDirection, SortKey } from "./sort-players.ts";
import { attributes, testPlayer } from "./test-support/player-fixtures.ts";

// Data rows, alike by nature. jscpd:ignore-start
const PLAYERS = [
  testPlayer({
    id: 5,
    name: "Żurawski",
    nameOrder: 3,
    age: 30,
    clubName: "Łódź",
    attributes: attributes(60),
  }),
  testPlayer({
    id: 2,
    name: "Brożek",
    nameOrder: 0,
    age: 26,
    clubName: null,
    attributes: attributes(70),
  }),
  testPlayer({
    id: 1,
    name: "Zieliński",
    nameOrder: 2,
    age: 26,
    clubName: "Wisła",
    attributes: attributes(40),
  }),
  testPlayer({
    id: 3,
    name: "Brożek",
    nameOrder: 1,
    age: 26,
    clubName: "Lech",
    attributes: attributes(70),
  }),
];
// jscpd:ignore-end

const ids = (key: SortKey, direction: SortDirection): readonly number[] =>
  sortPlayers(PLAYERS, key, direction).map((player) => player.id);

describe("sortPlayers", () => {
  it("sorts numbers both ways, breaking ties by name then id", () => {
    expect(ids("age", "ascending")).toEqual([2, 3, 1, 5]);
    expect(ids("age", "descending")).toEqual([5, 2, 3, 1]);
  });

  it("sorts names by their precomputed order", () => {
    expect(ids("name", "ascending")).toEqual([2, 3, 1, 5]);
    expect(ids("name", "descending")).toEqual([5, 1, 3, 2]);
  });

  it("sorts text in Polish alphabetical order, missing values last in either direction", () => {
    expect(ids("clubName", "ascending")).toEqual([3, 5, 1, 2]);
    expect(ids("clubName", "descending")).toEqual([1, 5, 3, 2]);
    expect(ids("youth", "ascending")).toEqual([2, 3, 1, 5]);
  });

  it("sorts text with the given collation", () => {
    const clubs = [
      testPlayer({ id: 1, clubName: "Hradec" }),
      testPlayer({ id: 2, clubName: "Chrudim" }),
    ];
    const order = (collator?: Intl.Collator) =>
      sortPlayers(clubs, "clubName", "ascending", collator && { collator }).map(
        (player) => player.id,
      );
    expect(order()).toEqual([2, 1]);
    expect(order(new Intl.Collator("cs"))).toEqual([1, 2]);
  });

  it("sorts a number with missing values last in either direction", () => {
    const rated = PLAYERS.map((player) => ({
      ...player,
      clubRating: player.clubName === null ? null : player.id,
    }));
    const order = (direction: SortDirection) =>
      sortPlayers(rated, "clubRating", direction).map((player) => player.id);
    expect(order("ascending")).toEqual([1, 3, 5, 2]);
    expect(order("descending")).toEqual([5, 3, 1, 2]);
  });

  // Like the end year, the years left start ascending: the contracts that run out first come first.
  it("sorts by the years left on a contract, ascending first, players without one last", () => {
    const players = [2, null, 0, 5].map((contractYearsLeft, index) =>
      testPlayer({ id: index + 1, name: `P${String(index)}`, contractYearsLeft }),
    );
    const order = (direction: SortDirection) =>
      sortPlayers(players, "contractYearsLeft", direction).map((player) => player.id);
    expect(order("ascending")).toEqual([3, 1, 4, 2]);
    expect(order("descending")).toEqual([4, 1, 3, 2]);
    expect(nextDirection({ key: "overall", direction: "descending" }, "contractYearsLeft")).toBe(
      "ascending",
    );
  });

  // The sort packs each value into one integer key: a rating with a decimal must not lose a player.
  it("sorts by the rolling match rating (KR), one decimal, keeping every player", () => {
    const rated = PLAYERS.map((player, index) => ({
      ...player,
      form: [6.9, 7.2, 6.3, 7.2][index] ?? null,
    }));
    const order = (direction: SortDirection) =>
      sortPlayers(rated, "form", direction).map((player) => player.id);
    expect(order("descending")).toEqual([2, 3, 5, 1]);
    expect(order("ascending")).toEqual([1, 5, 2, 3]);
  });

  it("sorts by the OVR at a chosen position, or at the preferred one without a choice", () => {
    const rated = PLAYERS.map((player) => ({
      ...player,
      positionCode: player.id,
      overallByCode: player.overallByCode.map((_, code) => (code === 4 ? 90 - player.id : code)),
    }));
    const order = (code?: number) =>
      sortPlayers(rated, "positionRating", "descending", { ratingCode: code }).map(
        (player) => player.id,
      );
    expect(order(4)).toEqual([1, 2, 3, 5]);
    expect(order()).toEqual([5, 3, 2, 1]);
  });

  it("sorts by the gain of the chosen position over the OVR, missing without a choice", () => {
    const rated = PLAYERS.map((player) => ({
      ...player,
      overall: 50 + player.id,
      overallByCode: player.overallByCode.map((value, code) => (code === 4 ? 60 : value)),
    }));
    const order = (code?: number) =>
      sortPlayers(rated, "ratingGain", "descending", { ratingCode: code }).map(
        (player) => player.id,
      );
    expect(order(4)).toEqual([1, 2, 3, 5]);
    expect(order()).toEqual(sortPlayers(rated, "name", "ascending").map((player) => player.id));
  });

  it("sorts by the peak at the chosen position, missing without a choice or a career", () => {
    const rated = PLAYERS.map((player) => ({
      ...player,
      peakByCode:
        player.id === 3
          ? []
          : Array.from({ length: 32 }, (_, code) => (code === 4 ? 90 - player.id : 50)),
    }));
    const order = (code?: number) =>
      sortPlayers(rated, "positionPeak", "descending", { ratingCode: code }).map(
        (player) => player.id,
      );
    expect(order(4)).toEqual([1, 2, 5, 3]);
    expect(order()).toEqual(sortPlayers(rated, "name", "ascending").map((player) => player.id));
  });

  // Prices reach 1e8: a key that packed the raw value with the name order and index passed 2^53.
  it("keeps every player of a full database sorted by a large price, missing prices last", () => {
    const priced = Array.from({ length: 13_000 }, (_, index) =>
      testPlayer({
        id: index,
        nameOrder: (index * 7919) % 13_000,
        price: index % 10 === 0 ? null : ((index * 104_729) % 100_000) * 1000,
      }),
    );
    for (const direction of ["ascending", "descending"] as const) {
      const sorted = sortPlayers(priced, "price", direction);
      expect(new Set(sorted.map((player) => player.id)).size).toBe(priced.length);
      const prices = sorted.map((player) => player.price);
      const present = prices.filter((price) => price !== null);
      expect(prices.slice(present.length).every((price) => price === null)).toBe(true);
      const sign = direction === "ascending" ? 1 : -1;
      expect(
        present.every(
          (price, index) => index === 0 || sign * (price - (present[index - 1] ?? 0)) >= 0,
        ),
      ).toBe(true);
    }
  });

  it("sorts by an attribute", () => {
    expect(ids("dribbling", "descending")).toEqual([2, 3, 5, 1]);
  });

  it("offers every range field as a sort key", () => {
    expect(RANGE_KEYS.filter((key) => !SORTABLE_KEYS.includes(key))).toEqual([]);
  });

  it("sorts position groups from the goal forward, not by their names", () => {
    const lines = [
      testPlayer({ id: 1, nameOrder: 0, positionGroup: "forwards" }),
      testPlayer({ id: 2, nameOrder: 1, positionGroup: "goalkeeper" }),
      testPlayer({ id: 3, nameOrder: 2, positionGroup: "centre-backs" }),
    ];
    const sorted = sortPlayers(lines, "positionGroup", "ascending").map((player) => player.id);
    expect(sorted).toEqual([2, 3, 1]);
  });

  it("sorts development types by code, early to late, not by their names", () => {
    const types = [
      testPlayer({ id: 1, nameOrder: 0, developmentType: 3 }),
      testPlayer({ id: 2, nameOrder: 1, developmentType: 1 }),
      testPlayer({ id: 3, nameOrder: 2, developmentType: 2 }),
    ];
    const order = (direction: SortDirection) =>
      sortPlayers(types, "developmentType", direction).map((player) => player.id);
    expect(order("ascending")).toEqual([2, 3, 1]);
    expect(order("descending")).toEqual([1, 3, 2]);
  });

  it("sorts by every yes / no field", () => {
    expect(FLAG_KEYS.filter((key) => !SORTABLE_KEYS.includes(key))).toEqual([]);
  });

  it("sorts a yes / no field by the filter's value, the unknown last", () => {
    const flagged = [
      testPlayer({ id: 1, nameOrder: 0, traits: [], clubWillSell: null, clubWillLoan: null }),
      testPlayer({
        id: 2,
        nameOrder: 1,
        traits: ["leadership"],
        clubWillSell: false,
        clubWillLoan: false,
      }),
      testPlayer({ id: 3, nameOrder: 2, traits: [], clubWillSell: true, clubWillLoan: true }),
    ];
    const order = (key: SortKey, direction: SortDirection) =>
      sortPlayers(flagged, key, direction).map((player) => player.id);
    expect(order("leadership", "descending")).toEqual([2, 1, 3]);
    for (const key of ["clubWillSell", "clubWillLoan"] as const) {
      expect(order(key, "descending")).toEqual([3, 2, 1]);
      expect(order(key, "ascending")).toEqual([2, 3, 1]);
    }
  });

  it("leaves the input untouched", () => {
    sortPlayers(PLAYERS, "age", "ascending");
    expect(PLAYERS.map((player) => player.id)).toEqual([5, 2, 1, 3]);
  });
});

describe("nextDirection", () => {
  it("turns the sorted key round, either way", () => {
    expect(nextDirection({ key: "age", direction: "ascending" }, "age")).toBe("descending");
    expect(nextDirection({ key: "age", direction: "descending" }, "age")).toBe("ascending");
  });

  it("starts a list's values ascending, as text, and numbers descending", () => {
    const from = { key: "overall", direction: "descending" } as const;
    const lists = [
      "positionGroup",
      "preferredFoot",
      "bodyType",
      "developmentType",
      "developmentStyle",
    ] as const;
    expect(lists.map((key) => nextDirection(from, key))).toEqual(lists.map(() => "ascending"));
    expect(nextDirection({ key: "age", direction: "ascending" }, "overall")).toBe("descending");
  });
});

describe("sortPlayers by the club state", () => {
  it("orders the states as their rules apply, not by name, without one last", () => {
    const players = [
      testPlayer({ id: 1, nameOrder: 0, squadState: "growing" }),
      testPlayer({ id: 2, nameOrder: 1 }),
      testPlayer({ id: 3, nameOrder: 2, squadState: "retiring" }),
      testPlayer({ id: 4, nameOrder: 3, squadState: "toSell" }),
    ];
    expect(sortPlayers(players, "squadState", "ascending").map((player) => player.id)).toEqual([
      3, 4, 1, 2,
    ]);
  });
});

describe("ratingValueOf", () => {
  const player = testPlayer({
    overall: 60,
    positionCode: 2,
    overallByCode: Array.from({ length: 32 }, (_, code) => 50 + code),
    peakByCode: Array.from({ length: 32 }, (_, code) => 70 + code),
  });

  it("gives the OVR at the chosen position, or at the preferred one without a choice", () => {
    expect(ratingValueOf(player, "positionRating", 4)).toBe(54);
    expect(ratingValueOf(player, "positionRating", null)).toBe(52);
  });

  it("gives the gain and the peak at the chosen position, none without a choice", () => {
    expect(ratingValueOf(player, "ratingGain", 4)).toBe(-6);
    expect(ratingValueOf(player, "positionPeak", 4)).toBe(74);
    expect(ratingValueOf(player, "ratingGain", null)).toBeNull();
    expect(ratingValueOf(player, "positionPeak", null)).toBeNull();
    expect(ratingValueOf({ ...player, overallByCode: [] }, "ratingGain", 4)).toBeNull();
  });
});
