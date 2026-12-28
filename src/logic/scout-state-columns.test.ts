import { describe, expect, it } from "vitest";
import { effectiveColumns } from "./columns.ts";
import { phoneColumns } from "./phone-columns.ts";
import { DEFAULT_SORT, initialScoutState, scoutReducer } from "./scout-state.ts";
import type { ScoutAction, ScoutState } from "./scout-state.ts";
import { canResetSettings } from "./settings-reset.ts";
import type { SortKey } from "./sort-players.ts";

/** Pins or unpins a column on a phone. */
const pin = (key: SortKey, pinned = true): ScoutAction => ({
  type: "column-pinned",
  key,
  pin: pinned,
});

const run = (actions: readonly ScoutAction[], from: ScoutState = initialScoutState): ScoutState =>
  actions.reduce(scoutReducer, from);

/** The user's change of a column; automatic: the filters and the sort show it without a choice. */
const turn = (key: SortKey, shown: boolean, automatic = false): ScoutAction => ({
  type: "column-shown",
  key,
  shown,
  automatic,
});

describe("column visibility", () => {
  it("records what the user turned on or off, the latest change last", () => {
    const state = run([
      turn("clubName", true),
      turn("dribbling", false, true),
      turn("height", true),
      turn("clubName", false),
      turn("clubName", true),
    ]);
    expect(state.columns).toEqual({ dribbling: "hidden", height: "shown", clubName: "shown" });
    expect(Object.keys(state.columns ?? {})).toEqual(["dribbling", "height", "clubName"]);
  });

  it("drops a choice that agrees with the automatic one, back to as it was", () => {
    // A column no filter asks for: shown, then hidden again.
    expect(run([turn("height", true), turn("height", false)]).columns).toEqual({});
    // A ranged column: hidden, then shown again.
    expect(run([turn("dribbling", false, true), turn("dribbling", true, true)]).columns).toEqual(
      {},
    );
    // The others' choices stay.
    expect(
      run([turn("weight", true), turn("height", true), turn("height", false)]).columns,
    ).toEqual({ weight: "shown" });
  });

  it("lets a range filter add a column again after it was shown and hidden", () => {
    const state = run([turn("height", true), turn("height", false)]);
    const columns = (ranges: Parameters<typeof phoneColumns>[0]["ranges"]) =>
      effectiveColumns(
        phoneColumns({
          showPotential: false,
          ratingCode: null,
          ratingPeakSet: false,
          ranges,
          sortKey: "name",
        }),
        state.columns,
        { showPotential: false, ratingCode: null, career: false, afterSigning: false },
      );
    expect(columns({})).toEqual(["overall"]);
    expect(columns({ height: { min: 180 } })).toEqual(["overall", "height"]);
  });

  it("is a view setting: no undo step, kept by the filter reset, not part of the filters", () => {
    const set = run([turn("weight", true)]);
    expect(set.undo).toEqual([]);
    const filtered = run(
      [
        { type: "filters-changed", filters: { ranges: { age: { max: 20 } } } },
        { type: "sort-changed", key: "age" },
      ],
      set,
    );
    expect(run([{ type: "filters-reset" }], filtered)).toMatchObject({
      columns: { weight: "shown" },
      filters: {},
      sort: DEFAULT_SORT,
    });
    // "Cofnij" brings back the filters and the sort, not the column.
    const undone = run([{ type: "undo" }, { type: "undo" }], filtered);
    expect(undone.columns).toEqual({ weight: "shown" });
    expect(undone.filters).toEqual({});
  });

  it("is cleared by Resetuj, which brings every setting back", () => {
    const set = run([
      turn("weight", true),
      turn("potential", true),
      { type: "sort-changed", key: "age" },
    ]);
    const reset = run([{ type: "settings-reset" }], set);
    expect(reset).not.toHaveProperty("columns");
    expect(reset.sort).toEqual(DEFAULT_SORT);
    // Nothing was set: the reset leaves the state without the field too.
    expect(run([{ type: "settings-reset" }])).not.toHaveProperty("columns");
  });

  it("comes back with the restored preferences, and stays as it is without them", () => {
    const base = { filters: {}, sort: DEFAULT_SORT, showPotential: false } as const;
    const columns = { clubName: "shown", dribbling: "hidden" } as const;
    expect(
      run([{ type: "preferences-restored", preferences: { ...base, columns } }]).columns,
    ).toEqual(columns);
    const set = run([turn("weight", true)]);
    expect(run([{ type: "preferences-restored", preferences: base }], set).columns).toEqual({
      weight: "shown",
    });
  });
});

describe("canResetSettings", () => {
  it("is false while every setting is at its default, an empty filter included", () => {
    expect(canResetSettings(initialScoutState)).toBe(false);
    expect(canResetSettings(run([{ type: "filters-changed", filters: { text: " " } }]))).toBe(
      false,
    );
  });

  it("is true once any setting the reset brings back differs, and false after the reset", () => {
    const changed: readonly ScoutAction[] = [
      { type: "filters-changed", filters: { text: "Lewandowski" } },
      turn("weight", true),
      { type: "sort-changed", key: "age" },
      { type: "sort-changed", key: "overall" },
      { type: "potential-shown", shown: true },
    ];
    for (const action of changed) expect(canResetSettings(run([action]))).toBe(true);
    const all = run(changed);
    expect(canResetSettings(all)).toBe(true);
    expect(canResetSettings(run([{ type: "settings-reset" }], all))).toBe(false);
  });
});

describe("pinned columns", () => {
  it("pins up to two columns, the oldest dropped when a third joins", () => {
    const state = run([pin("overall"), pin("potential"), pin("age")]);
    expect(state.pinnedColumns).toEqual(["potential", "age"]);
    expect(run([pin("age"), pin("age", false)])).not.toHaveProperty("pinnedColumns");
    // No pin left: the field goes, as it came.
    expect(run([pin("overall"), pin("overall", false)])).not.toHaveProperty("pinnedColumns");
  });

  it("never pins the name, nor changes anything for the same pin again", () => {
    expect(run([pin("name")])).not.toHaveProperty("pinnedColumns");
    expect(run([pin("overall"), pin("overall")]).pinnedColumns).toEqual(["overall"]);
  });

  it("unpins a column the user hides", () => {
    const state = run([pin("overall"), pin("age"), turn("overall", false)]);
    expect(state.pinnedColumns).toEqual(["age"]);
    // Hiding a column that was not pinned leaves the others' pins as they are.
    expect(run([pin("age"), turn("overall", false)]).pinnedColumns).toEqual(["age"]);
    expect(run([pin("age"), turn("age", false)])).not.toHaveProperty("pinnedColumns");
    expect(run([turn("age", false)])).not.toHaveProperty("pinnedColumns");
  });

  it("is a view setting: no undo step, kept by the filter reset, cleared by Resetuj", () => {
    const state = run([
      pin("overall"),
      { type: "sort-changed", key: "age", direction: "descending" },
    ]);
    expect(state.undo).toHaveLength(1);
    expect(run([{ type: "filters-reset" }], state)).toMatchObject({ pinnedColumns: ["overall"] });
    expect(run([{ type: "settings-reset" }], state)).not.toHaveProperty("pinnedColumns");
    expect(canResetSettings(state)).toBe(true);
  });

  it("comes back with the restored preferences, and stays as it is without them", () => {
    const base = { filters: {}, sort: DEFAULT_SORT, showPotential: false } as const;
    expect(
      run([{ type: "preferences-restored", preferences: { ...base, pinnedColumns: ["overall"] } }])
        .pinnedColumns,
    ).toEqual(["overall"]);
    const set = run([pin("overall")]);
    expect(run([{ type: "preferences-restored", preferences: base }], set).pinnedColumns).toEqual([
      "overall",
    ]);
  });
});

describe("a sort with its direction", () => {
  it("sets the key and its direction at once, as the phone's Sortuj list asks", () => {
    const sorted = run([{ type: "sort-changed", key: "age", direction: "descending" }]);
    expect(sorted.sort).toEqual({ key: "age", direction: "descending" });
    // An undo step, as a click on a column heading is.
    expect(run([{ type: "undo" }], sorted).sort).toEqual(DEFAULT_SORT);
  });
});
