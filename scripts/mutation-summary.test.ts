import { describe, expect, it } from "vitest";
import { mutationSummary } from "./mutation-summary.ts";

const GITHUB_LIMIT_BYTES = 1024 * 1024;

const TABLE = `----------|--------|
File      |  total |
----------|--------|
All files |  96.20 |
 undo.ts  |  97.14 |
----------|--------|`;

const survivor = (line: number) => `[Survived] StringLiteral
src/logic/undo.ts:${String(line)}:3
-   const name = "Łódź";
+   const name = "";`;

const outputOf = (...mutants: readonly string[]) =>
  ["Mutation testing 99% (elapsed: ~9m)", ...mutants, TABLE, "INFO Done in 9 minutes."].join(
    "\n\n",
  );

describe("mutationSummary", () => {
  it("shows the score per file and each survivor without the tests that ran", () => {
    const uncovered = survivor(2).replace("Survived", "NoCoverage");
    const summary = mutationSummary(
      outputOf(
        `${survivor(1)}\nTests ran:\n    undo > takes a step back\n  and 67 more tests!`,
        uncovered,
        `${survivor(3)}\nRan all tests for this mutant.`,
      ),
    );
    expect(summary).toContain(`~~~text\n${TABLE}\n~~~`);
    expect(summary).toContain(
      `~~~diff\n${[survivor(1), uncovered, survivor(3)].join("\n\n")}\n~~~`,
    );
    expect(summary).toContain("3 of 3 mutants");
    expect(summary).not.toMatch(/takes a step back|all tests|elapsed|Done in/u);
  });

  it("cuts the survivors under GitHub's limit and says where the rest is", () => {
    const summary = mutationSummary(
      outputOf(...Array.from({ length: 20_000 }, (_, index) => survivor(index))),
    );
    expect(Buffer.byteLength(summary)).toBeLessThan(GITHUB_LIMIT_BYTES);
    expect(Buffer.byteLength(summary)).toBeGreaterThan(GITHUB_LIMIT_BYTES / 2);
    expect(summary).toContain("of 20000 mutants");
    expect(summary).toContain("mutation-report artifact");
    expect(summary.endsWith(`+   const name = "";\n~~~`)).toBe(true);
  });

  it("says so when the run ended without a score", () => {
    expect(mutationSummary("ERROR Stryker Unexpected error")).toBe(
      "No mutation score: Stryker did not finish.",
    );
  });
});
