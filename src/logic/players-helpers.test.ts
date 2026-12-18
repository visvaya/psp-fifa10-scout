import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { MockInstance } from "vitest";
import { attributesOf } from "./attributes.ts";
import { searchKey } from "./player-names.ts";
import { playerRow, testPlayer } from "./test-support/player-fixtures.ts";
import { withNameOrder } from "./players.ts";

describe("searchKey", () => {
  it("drops case and diacritics, ł included", () => {
    expect(searchKey("Paweł ŻURAWSKI Łoś")).toBe("pawel zurawski los");
  });
});

describe("attributesOf", () => {
  it("rejects a players row without every attribute column", () => {
    const { reflexes: _, ...partial } = playerRow({});
    expect(() => attributesOf(partial)).toThrow(/lack attribute columns/);
  });
});

describe("loading the module", () => {
  // Loaded in a hook, not in the test: Stryker mutates code that a test loads for that test only.
  let collator: MockInstance<typeof Intl.Collator>;
  beforeAll(async () => {
    collator = vi.spyOn(Intl, "Collator");
    vi.resetModules();
    await import("./players.ts");
  });
  afterAll(() => {
    collator.mockRestore();
  });

  // The Polish collator is costly to build (lazy.ts), and the start screen does not need it.
  it("builds no collator", () => {
    expect(collator).not.toHaveBeenCalled();
  });
});

describe("withNameOrder", () => {
  it("orders players of one name by their ids", () => {
    const [late, early, other] = [
      testPlayer({ id: 9, name: "Kowalski" }),
      testPlayer({ id: 2, name: "Kowalski" }),
      testPlayer({ id: 5, name: "Adamski" }),
    ];
    const order = new Map(withNameOrder([late, early, other]).map((p) => [p.id, p.nameOrder]));
    expect([order.get(5), order.get(2), order.get(9)]).toEqual([0, 1, 2]);
  });
});
