import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** How many numbers each path command takes at a time. */
const ARGUMENTS: Readonly<Record<string, number>> = {
  m: 2,
  l: 2,
  h: 1,
  v: 1,
  c: 6,
  s: 4,
  q: 4,
  t: 2,
  a: 7,
  z: 0,
};

const isWhole = (command: string, rest: string): boolean => {
  const size = ARGUMENTS[command.toLowerCase()];
  const numbers = rest.match(/-?(?:\d+\.?\d*|\.\d+)/gu)?.length ?? 0;
  return size === undefined
    ? false
    : size === 0
      ? numbers === 0
      : numbers > 0 && numbers % size === 0;
};

// A browser draws a broken path up to the mistake and says nothing.
describe("icon paths", () => {
  const paths = [...readFileSync("src/ui/icon.tsx", "utf8").matchAll(/(\w+):\s*"(M[^"]+)"/gu)].map(
    ([, name = "", path = ""]) => [name, path] as const,
  );

  it("finds the icons", () => {
    expect(paths.length).toBeGreaterThan(10);
  });

  it.each(paths)("%s has whole commands", (_name, path) => {
    const broken = [...path.matchAll(/([a-zA-Z])([^a-zA-Z]*)/gu)].filter(
      ([, command = "", rest = ""]) => !isWhole(command, rest),
    );
    expect(broken.map(([text]) => text)).toEqual([]);
  });
});
