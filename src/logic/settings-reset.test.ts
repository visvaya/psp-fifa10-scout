import { describe, expect, it } from "vitest";
import { initialScoutState } from "./scout-state.ts";
import type { ResetSettings } from "./settings-reset.ts";
import { canResetSettings } from "./settings-reset.ts";

describe("canResetSettings", () => {
  it("is off for the settings Resetuj leaves", () => {
    expect(canResetSettings(initialScoutState)).toBe(false);
    expect(canResetSettings({ ...initialScoutState, columns: {} })).toBe(false);
  });

  it.each<[string, Partial<ResetSettings>]>([
    ["a filter", { filters: { text: "a" } }],
    ["the sorting", { sort: { key: "age", direction: "ascending" } }],
    ["the potential", { showPotential: true }],
    ["a column", { columns: { age: "hidden" } }],
    ["a pinned column", { pinnedColumns: ["overall"] }],
    ["the tie order", { tieOrder: ["formation"] }],
    ["the profile after signing", { afterSigning: true }],
    ["the contract length", { transferYears: 2 }],
    ["the profile at the peak", { atPeak: true }],
    ["the approximate portraits", { approximatePortraits: true }],
    ["the portraits beside every column", { alwaysPortraits: true }],
  ])("is on for %s", (_, change) => {
    expect(canResetSettings({ ...initialScoutState, ...change })).toBe(true);
  });
});
