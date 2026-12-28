import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { useListScroll } from "./list-scroll.ts";

/** A store from the public hook, as the app gets one. */
const storeOf = () => {
  const found: ReturnType<typeof useListScroll>[] = [];
  const Probe = () => {
    found.push(useListScroll());
    return null;
  };
  renderToStaticMarkup(createElement(Probe));
  const [store] = found;
  if (store === undefined) throw new Error("the hook returned no store");
  return store;
};

describe("the list scroll store", () => {
  it("starts a fresh list at its saved offset only for the same result", () => {
    const scroll = storeOf();
    expect(scroll.start("a")).toBe(0);
    scroll.show("a");
    scroll.save(3000);
    expect(scroll.start("a")).toBe(3000);
    // Gone for another view, it returns to the same result's offset.
    scroll.detach();
    expect(scroll.start("a")).toBe(3000);
    // A fresh list with another result starts at 0 without touching the stored offset.
    expect(scroll.start("b")).toBe(0);
    expect(scroll.start("a")).toBe(3000);
    scroll.show("b");
    expect(scroll.start("b")).toBe(0);
    expect(scroll.start("a")).toBe(0);
  });

  it("keeps the offset when the result changes while the list stays on screen", () => {
    const scroll = storeOf();
    scroll.show("a");
    scroll.save(3000);
    expect(scroll.start("b")).toBe(3000);
    scroll.show("b");
    expect(scroll.start("b")).toBe(3000);
    scroll.detach();
    expect(scroll.start("b")).toBe(3000);
    expect(scroll.start("a")).toBe(0);
  });

  it("starts at the top after no matches", () => {
    const scroll = storeOf();
    scroll.show("a");
    scroll.save(3000);
    scroll.empty();
    expect(scroll.start("a")).toBe(0);
    scroll.show("a");
    expect(scroll.start("a")).toBe(0);
  });
});
