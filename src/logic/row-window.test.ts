import { describe, expect, it } from "vitest";
import { rowWindow } from "./row-window.ts";

describe("rowWindow", () => {
  it("draws the rows on screen with a margin on both sides", () => {
    expect(rowWindow({ count: 1000, first: 100, visible: 20 })).toEqual({ start: 88, end: 132 });
  });

  it("stays inside the list at both ends", () => {
    expect(rowWindow({ count: 1000, first: 0, visible: 20 })).toEqual({ start: 0, end: 32 });
    expect(rowWindow({ count: 1000, first: 990, visible: 20 })).toEqual({ start: 968, end: 1000 });
  });

  it("draws the end of a list that became shorter than the scroll place", () => {
    expect(rowWindow({ count: 30, first: 500, visible: 10 })).toEqual({ start: 8, end: 30 });
  });

  it("draws every row of a short list and none of an empty one", () => {
    expect(rowWindow({ count: 3, first: 0, visible: 20 })).toEqual({ start: 0, end: 3 });
    expect(rowWindow({ count: 0, first: 5, visible: 20 })).toEqual({ start: 0, end: 0 });
  });
});
