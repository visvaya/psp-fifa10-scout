import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { initialScoutState, scoutReducer } from "../logic/scout-state.ts";
import type { ScoutState } from "../logic/scout-state.ts";
import { FilterChips } from "./filter-chips.tsx";

const markup = (state: ScoutState) =>
  renderToStaticMarkup(
    <FilterChips
      filters={state.filters}
      players={[]}
      positionName={String}
      folded
      dispatch={() => undefined}
    />,
  );

describe("the folded filter chips", () => {
  it("show no empty fold once the last filter is removed", () => {
    const filtered = scoutReducer(initialScoutState, {
      type: "filters-changed",
      filters: { text: "a" },
    });
    expect(markup(filtered)).toContain("Aktywne filtry (1)");
    const html = markup(scoutReducer(filtered, { type: "filter-removed", id: "text" }));
    expect(html).toBe("");
  });

  it("leave out a filter the row shows in its own button", () => {
    const filtered = scoutReducer(initialScoutState, {
      type: "filters-changed",
      filters: { ranges: { age: { max: 25 } }, flags: { leadership: true } },
    });
    const html = renderToStaticMarkup(
      <FilterChips
        filters={filtered.filters}
        players={[]}
        positionName={String}
        folded={false}
        hidden={new Set(["ranges.age"])}
        dispatch={() => undefined}
      />,
    );
    expect(html).not.toContain("Wiek");
    expect(html).toContain("Lider");
  });
});
