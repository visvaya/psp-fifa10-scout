import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { initialScoutState, scoutReducer } from "../logic/scout-state.ts";
import type { ScoutState } from "../logic/scout-state.ts";
import { FilterChips } from "./filter-chips.tsx";

const markup = (state: ScoutState) =>
  renderToStaticMarkup(
    <FilterChips
      filters={state.filters}
      settings={state}
      players={[]}
      positionName={String}
      folded
      dispatch={() => undefined}
    />,
  );

describe("the folded filter chips", () => {
  it("show no empty fold once the last filter is removed, only the way back", () => {
    const filtered = scoutReducer(initialScoutState, {
      type: "filters-changed",
      filters: { text: "a" },
    });
    expect(markup(filtered)).toContain("Aktywne filtry (1)");
    const html = markup(scoutReducer(filtered, { type: "filter-removed", id: "text" }));
    expect(html).not.toContain("Aktywne filtry");
    expect(html).toContain("Cofnij");
  });
});
