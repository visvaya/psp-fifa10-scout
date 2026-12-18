// Plants one known violation per gate in the checkout, runs that gate's own command and requires it to fail and
// to name the planted file. A gate that has never failed proves nothing: it passes just as well when a config
// change or a scope cut has left it checking nothing. When a canary passes, fix the gate, never the canary.
//
// Usage: pnpm gate:canaries (needs a clean working tree, a POSIX shell and Docker)
// Exit codes: 0 every gate failed on its canary, 1 a gate is blind, CI does not run it or the tree is not clean.
//
// Gates without a canary: actionlint and zizmor, whose commands live in security.yml alone; the Playwright image
// and size checks, which read fixed files and have unit tests; the browser tests, which check behaviour. The secrets canary
// covers the image and its rules, not the options of the history scan in security.yml (--log-opts=--all).
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";

interface Canary {
  readonly name: string;
  readonly files: Readonly<Record<string, string>>;
  readonly command: readonly [string, ...string[]];
  /** What the gate's output must hold: the planted file and, where several rules share a gate, the rule. */
  readonly expected: readonly string[];
}

const MARK = "gate-canary";
const CODE_DIRECTORIES = ["src", "scripts", "e2e"];
const EM_DASH = String.fromCodePoint(0x2014);
// In a format gitleaks knows, put together here so this file holds no match.
const TOKEN = ["ghp", "x7Kq2Vb9Lm4Tz8Rw1Yc6Nd3Hf5Jg0Ps2Au4E"].join("_");

const lines = (...text: readonly string[]): string => `${text.join("\n")}\n`;

const copiedBlock = (name: string): string =>
  lines(
    `export const ${name} = (values: readonly number[]): number[] => [`,
    ...Array.from({ length: 16 }, (_, index) => `  (values[${index}] ?? 0) * ${index + 3},`),
    "];",
  );

/** One canary per directory with code: a gate's scope is often cut by directory. */
const inEachDirectory = (name: string, script: string, text: string, rule?: string): Canary[] =>
  CODE_DIRECTORIES.map((directory) => ({
    name: `${name} in ${directory}/`,
    files: { [`${directory}/${MARK}.ts`]: text },
    command: ["pnpm", script],
    expected: [`${directory}/${MARK}.ts`, ...(rule === undefined ? [] : [rule])],
  }));

const CANARIES: readonly Canary[] = [
  ...inEachDirectory("types", "typecheck", lines('export const canary: number = "x";')),
  ...inEachDirectory("format", "format:check", lines("export const canary   =   [1,2,  3];")),
  ...inEachDirectory(
    "type-aware lint",
    "lint",
    lines(
      "const load = async () => Promise.resolve(1);",
      "export const canary = () => {",
      "  load();",
      "};",
    ),
    "no-floating-promises",
  ),
  ...inEachDirectory(
    "comment language",
    "lint:comment-language",
    lines("// To jest komentarz, ktory nie powinien przejsc.", "export const canary = 1;"),
  ),
  {
    name: "layer boundaries",
    files: {
      [`src/logic/${MARK}.ts`]: lines(
        'import { useState } from "react";',
        "export const canary = () => [useState, Date.now(), localStorage];",
      ),
    },
    command: ["pnpm", "lint"],
    expected: [
      `src/logic/${MARK}.ts`,
      "no-restricted-imports",
      "no-restricted-properties",
      "no-restricted-globals",
    ],
  },
  {
    name: "data layer boundary",
    files: {
      [`src/data/${MARK}.ts`]: lines(
        'import { lazy } from "../logic/lazy.ts";',
        "export const canary = () => lazy;",
      ),
    },
    command: ["pnpm", "lint"],
    // The rule's own help text is missing from the format oxlint uses in GitHub Actions.
    expected: [`src/data/${MARK}.ts`, "'../logic/lazy.ts' import is restricted"],
  },
  {
    name: "browser test guards",
    files: {
      [`e2e/${MARK}.spec.ts`]: lines(
        'import { expect, test } from "./support.ts";',
        "",
        'test.only("checks nothing", async ({ page }) => {',
        "  await page.waitForTimeout(1);",
        '  await page.waitForLoadState("networkidle");',
        "});",
        "",
        'test.skip("may check nothing", async ({ page }) => {',
        '  if (page.url() === "") expect(1).toBe(1);',
        "});",
      ),
    },
    command: ["pnpm", "lint"],
    expected: [
      `e2e/${MARK}.spec.ts`,
      "playwright(expect-expect)",
      "playwright(no-conditional-expect)",
      "playwright(no-conditional-in-test)",
      "playwright(no-skipped-test)",
      "playwright(no-focused-test)",
      "playwright(no-wait-for-timeout)",
      "playwright(no-networkidle)",
    ],
  },
  {
    name: "unexpected console output",
    files: {
      [`src/logic/${MARK}.test.ts`]: lines(
        'import { expect, it } from "vitest";',
        "",
        'it("warns", () => {',
        '  console.warn("canary");',
        "  expect(1).toBe(1);",
        "});",
      ),
    },
    command: ["pnpm", "test:coverage"],
    expected: [`src/logic/${MARK}.test.ts`, "console.warn: canary"],
  },
  {
    name: "coverage of logic",
    files: {
      [`src/logic/${MARK}.ts`]: lines("export const canary = (value: number) => value + 1;"),
    },
    command: ["pnpm", "test:coverage"],
    expected: [`${MARK}.ts`, 'does not meet "src/logic/**" threshold'],
  },
  {
    name: "dead code",
    files: { [`src/logic/${MARK}.ts`]: lines("export const canary = 1;") },
    command: ["pnpm", "check:unused"],
    expected: [`src/logic/${MARK}.ts`],
  },
  {
    // Only `knip --production` sees it: to the default run the test is a user. This plants a whole unused file;
    // an unused export of a used file would need an edit of an existing one.
    name: "dead code kept alive by its test",
    files: {
      [`src/logic/${MARK}.ts`]: lines("export const canary = 1;"),
      [`src/logic/${MARK}.test.ts`]: lines(
        'import { expect, it } from "vitest";',
        `import { canary } from "./${MARK}.ts";`,
        "",
        'it("is one", () => {',
        "  expect(canary).toBe(1);",
        "});",
      ),
    },
    command: ["pnpm", "check:unused"],
    expected: [`src/logic/${MARK}.ts`],
  },
  {
    name: "duplicated code",
    files: {
      [`src/logic/${MARK}.ts`]: copiedBlock("canary"),
      [`src/ui/${MARK}.ts`]: copiedBlock("copy"),
    },
    command: ["pnpm", "check:duplicates"],
    expected: [`src/logic/${MARK}.ts`],
  },
  {
    name: "text rules",
    files: { [`${MARK}.md`]: lines("# Canary", "", `A sentence ${EM_DASH} with an em dash.`) },
    command: ["pnpm", "check:text"],
    expected: [`${MARK}.md`],
  },
  {
    name: "Markdown lint",
    files: { [`${MARK}.md`]: lines("# Canary", "", "See https://example.com for details.") },
    command: ["pnpm", "lint:md"],
    expected: [`${MARK}.md`, "MD034"],
  },
  {
    name: "links in documents",
    files: { [`${MARK}.md`]: lines("# Canary", "", "[gone](no-such-file.md)") },
    command: ["pnpm", "check:links"],
    expected: [`${MARK}.md`, "no-such-file.md"],
  },
  {
    // The image and rules of the history scan in security.yml, over files: a planted file is in no commit.
    name: "secrets",
    files: { [`src/${MARK}.ts`]: lines(`export const canary = "${TOKEN}";`) },
    command: [
      "sh",
      "-c",
      'docker build --quiet --tag gitleaks .github/gitleaks && docker run --rm --volume "$PWD:/repo:ro" gitleaks dir /repo/src --redact --no-banner --verbose',
    ],
    expected: [`src/${MARK}.ts`, "github-pat"],
  },
];

const git = (...args: readonly string[]): string => execFileSync("git", args, { encoding: "utf8" });

const treeStatus = (): string => git("status", "--porcelain", "--untracked-files=all").trim();

/** What is wrong with the gate, or null when it failed on the planted violation as it should. */
const findProblem = ({ files, command, expected }: Canary): string | null => {
  const paths = Object.keys(files);
  try {
    for (const [path, text] of Object.entries(files)) writeFileSync(path, text, { flag: "wx" });
    // Some gates list their files through git, which leaves out what is not in the index.
    git("add", "--", ...paths);
    const [program, ...args] = command;
    const result = spawnSync(program, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    if (result.error !== undefined) return `could not run: ${result.error.message}`;
    if (result.status === 0) return "the gate passed with the violation planted";
    const output = `${result.stdout}${result.stderr}`;
    const missing = expected.filter((text) => !output.includes(text));
    return missing.length === 0
      ? null
      : `the gate failed, but not on the canary: no ${missing.join(", ")} in\n${output.slice(-2000)}`;
  } finally {
    for (const path of paths) rmSync(path, { force: true });
    git("reset", "--quiet", "--", ...paths);
  }
};

/** The package scripts the canaries run that CI does not: a gate nothing calls protects nothing. */
const scriptsOutsideCi = (): string[] => {
  const workflow = readFileSync(".github/workflows/ci.yml", "utf8").replaceAll(/^\s*#.*$/gm, "");
  const verify = /"verify": "(.*)"/.exec(readFileSync("package.json", "utf8"))?.[1] ?? "";
  const commands = /\bpnpm verify$/m.test(workflow) ? `${verify}\n${workflow}` : workflow;
  const called = new Set([...commands.matchAll(/\bpnpm ([\w:-]+)/g)].map(([, script]) => script));
  return [
    ...new Set(
      CANARIES.flatMap(({ command: [program, script] }) =>
        program === "pnpm" && script !== undefined && !called.has(script) ? [script] : [],
      ),
    ),
  ];
};

const main = (): number => {
  if (treeStatus() !== "") {
    console.error("The working tree is not clean; commit the changes first, so none can be lost.");
    return 1;
  }
  const uncalled = scriptsOutsideCi();
  if (uncalled.length > 0) {
    console.error(`Neither pnpm verify nor ci.yml runs: ${uncalled.join(", ")}`);
    return 1;
  }
  const blind = CANARIES.filter((canary) => {
    const problem = findProblem(canary);
    console.log(problem === null ? `ok    ${canary.name}` : `BLIND ${canary.name}: ${problem}`);
    return problem !== null;
  });
  const left = treeStatus();
  if (left !== "") console.error(`The canaries left files behind:\n${left}`);
  return blind.length === 0 && left === "" ? 0 : 1;
};

process.exitCode = main();
