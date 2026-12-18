import { describe, expect, it } from "vitest";
import { PREFERENCE_MIGRATIONS } from "./preferences-migrations.ts";

const step =
  (index: number) =>
  (value: unknown): unknown =>
    PREFERENCE_MIGRATIONS[index]?.(value);
const [fromV2, fromV3, fromV5] = [step(0), step(1), step(3)];

describe("the migration from version 2", () => {
  it("moves a contract limit to a range and leaves none when there was none", () => {
    expect(fromV2({ filters: { contractEndsBy: 2011, age: { min: 20 } } })).toMatchObject({
      filters: { ranges: { contractEndYear: { max: 2011 }, age: { min: 20 } } },
    });
    expect(fromV2({ filters: {} })).toStrictEqual({
      filters: {
        ranges: {
          age: undefined,
          potential: undefined,
          overall: undefined,
          contractEndYear: undefined,
        },
        lists: {
          positionGroup: undefined,
          leagueId: undefined,
          clubId: undefined,
          nationalityId: undefined,
        },
      },
    });
  });
});

describe("the migration from version 3", () => {
  it("splits the old groups and keeps what is no group name", () => {
    const value = { filters: { lists: { positionGroup: ["wide", 5, "forwards"] } } };
    expect(fromV3(value)).toStrictEqual({
      filters: { lists: { positionGroup: ["side-midfield", "wingers", 5, "forwards"] } },
    });
  });
});

describe("the migration from version 5", () => {
  it("leaves a value that is no record as it is", () => {
    expect(fromV5("preferences")).toBe("preferences");
  });

  it("turns the two list flags into one choice and keeps the other flags", () => {
    const filters = { flags: { onMyList: true, shortlisted: true, leadership: true } };
    expect(fromV5({ filters })).toStrictEqual({
      filters: { flags: { leadership: true }, onList: "both" },
    });
    expect(fromV5({ filters: { flags: { shortlisted: false } } })).toStrictEqual({
      filters: { flags: {}, onList: "none" },
    });
  });

  it("adds neither flags nor a list choice to filters that had none", () => {
    expect(fromV5({ filters: { text: "a" } })).toStrictEqual({ filters: { text: "a" } });
    expect(fromV5({ filters: { flags: { leadership: true } } })).toStrictEqual({
      filters: { flags: { leadership: true } },
    });
  });

  it("moves the list flags of the saved sets too", () => {
    const set = { name: "a", filters: { flags: { onMyList: true } } };
    expect(fromV5({ filters: {}, filterSets: [set, 7] })).toStrictEqual({
      filters: {},
      filterSets: [{ name: "a", filters: { flags: {}, onList: "tool" } }, 7],
    });
  });
});
