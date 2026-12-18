import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";
import { headersForAllPaths } from "./scripts/check-deployment.ts";

export default defineConfig({
  // Relative URLs: the same build works at the site root and under a sub-path (GitHub Pages).
  base: "./",
  plugins: [react()],
  // No build.target: Vite 8's default (Chrome and Edge 111, Firefox 114, Safari 16.4) holds, so tsconfig `lib`
  // stays at ES2022, the newest year inside it (toSorted needs Firefox 115). Move both together.
  // The host's headers (public/_headers), so the browser tests run under the production security policy.
  preview: { headers: headersForAllPaths(readFileSync("public/_headers", "utf8")) },
  test: {
    environment: "node",
    setupFiles: ["scripts/test-support/console-guard.ts"],
    // Browser tests run under Playwright (pnpm test:e2e).
    // The .mjs script tests are written for node:test (pnpm test:scripts).
    exclude: [...configDefaults.exclude, "e2e/**", "scripts/*.test.mjs"],
    coverage: {
      provider: "v8",
      include: ["src/logic/**", "src/data/**"],
      // Test builders are not product code; their fallbacks for impossible indexes stay unrun.
      exclude: ["**/test-support/**", "**/*.test.ts"],
      // Ratchet: the values measured on 2026-11-03. Raise them with tests, never lower them to pass.
      thresholds: {
        "src/data/**": { statements: 100, branches: 95, functions: 100, lines: 100 },
        "src/logic/**": { statements: 100, branches: 95, functions: 100, lines: 100 },
      },
    },
  },
});
