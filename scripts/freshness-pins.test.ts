import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const field = (value: unknown, key: string): unknown => Reflect.get(Object(value), key);

// The weekly check reads the newest versions from the network; that the patterns still match needs none.
const list: unknown = JSON.parse(readFileSync(".github/freshness.json", "utf8"));
const items = field(list, "items");
const pins = (Array.isArray(items) ? items : [])
  .filter((item: unknown) => field(item, "mechanism") === "job")
  .filter((item: unknown) => field(field(item, "check"), "nodeFloor") !== true)
  .map((item: unknown) => ({
    name: String(field(item, "name")),
    file: String(field(field(item, "check"), "file")),
    pattern: String(field(field(item, "check"), "pattern")),
  }));

it("finds the pinned items in the list", () => {
  expect(pins.length).toBeGreaterThan(0);
});

it.each(pins)("reads the version of $name from $file", ({ file, pattern }) => {
  expect(new RegExp(pattern, "m").exec(readFileSync(file, "utf8"))?.[1]).toMatch(/^\d/);
});
