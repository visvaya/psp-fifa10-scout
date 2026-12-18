import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const DAY_MS = 24 * 60 * 60 * 1000;

it("publishes a security contact that is renewed a month before it expires (RFC 9116)", () => {
  const text = readFileSync("public/.well-known/security.txt", "utf8");
  expect(text).toMatch(/^Contact: https:/m);
  const expiries = [...text.matchAll(/^Expires: (.+)$/gm)].map(([, date = ""]) => Date.parse(date));
  expect(expiries).toHaveLength(1);
  const daysLeft = ((expiries[0] ?? 0) - Date.now()) / DAY_MS;
  expect(daysLeft).toBeGreaterThan(30);
  // Section 2.5.5: at most a year ahead.
  expect(daysLeft).toBeLessThan(366);
});

it("reaches the deploy job: the build's upload includes hidden folders", () => {
  const workflow = readFileSync(".github/workflows/ci.yml", "utf8");
  const upload = workflow.split(/^ {6}- /m).find((step) => step.includes("name: dist-"));
  expect(upload).toContain("include-hidden-files: true");
});
