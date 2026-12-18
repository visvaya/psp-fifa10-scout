import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("pins one gitleaks version for the history scan's image and the artifact scan's archive", () => {
  const image = /gitleaks:v([\d.]+)@/.exec(readFileSync(".github/gitleaks/Dockerfile", "utf8"));
  const archive = /gitleaks_([\d.]+)_/.exec(
    readFileSync(".github/gitleaks/linux-x64.sha256", "utf8"),
  );
  expect(image?.[1]).toBeDefined();
  expect(archive?.[1], "copy the new release's checksum line to linux-x64.sha256").toBe(image?.[1]);
});
