// The job summary of a mutation run, from Stryker's text output: the score per file, then each mutant no
// test killed, without the tests that ran.
//
// Usage: node scripts/mutation-summary.ts <Stryker's output file>  (prints Markdown)
import { readFileSync } from "node:fs";

/** Under GitHub's limit of 1024 KiB, past which it drops the whole summary. */
const MAX_SUMMARY_BYTES = 900 * 1024;

const SCORE_TABLE = /^-+\|[-|]+$[^]*\|$/mu;
/** A mutant's kind, place and change, up to a blank line or the tests that ran. */
const SURVIVOR = /^\[(?:Survived|NoCoverage)\][^]*?(?=\n(?:\n|Tests ran:|Ran all tests))/gmu;

export const mutationSummary = (output: string): string => {
  const table = SCORE_TABLE.exec(output)?.[0];
  if (table === undefined) return "No mutation score: Stryker did not finish.";
  const survivors = output.match(SURVIVOR) ?? [];
  let bytes = Buffer.byteLength(table);
  const firstCut = survivors.findIndex((survivor) => {
    bytes += Buffer.byteLength(survivor) + 2;
    return bytes > MAX_SUMMARY_BYTES;
  });
  const shown = firstCut === -1 ? survivors : survivors.slice(0, firstCut);
  return [
    "### Mutation testing",
    ["~~~text", table, "~~~"].join("\n"),
    `${String(shown.length)} of ${String(survivors.length)} mutants no test killed; the full report is in the mutation-report artifact.`,
    ["~~~diff", shown.join("\n\n"), "~~~"].join("\n"),
  ].join("\n\n");
};

if (import.meta.main) {
  const [file] = process.argv.slice(2);
  if (file === undefined) throw new Error("Usage: node scripts/mutation-summary.ts <output file>");
  console.log(mutationSummary(readFileSync(file, "utf8")));
}
