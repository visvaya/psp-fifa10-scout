import { defineConfig, devices } from "@playwright/test";

// E2E_PORT lets two checkouts test side by side; each always starts its own preview, because a server
// already on the port may be another checkout's build.
const PORT = Number(process.env["E2E_PORT"] ?? "4173");
const CI = (process.env["CI"] ?? "") !== "";
// BROWSER_TESTS_EDGE (the Edge on Windows workflow): Chromium runs in the Microsoft Edge that is already on the
// machine, and WebKit is left out.
const EDGE = (process.env["BROWSER_TESTS_EDGE"] ?? "") !== "";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: CI,
  retries: 0,
  // A browser that stops answering fails every later test at its full timeout; ten failures end the run, so its
  // traces are still uploaded before the job's time limit.
  maxFailures: CI ? 10 : 0,
  // Should retries ever be turned on for diagnosis, a test that passes only on a retry still fails the run.
  failOnFlakyTests: CI,
  reporter: "list",
  // A failed test keeps its trace, which CI uploads (a flaky test left no other evidence).
  use: { baseURL: `http://localhost:${String(PORT)}`, trace: "retain-on-failure" },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], ...(EDGE ? { channel: "msedge" } : {}) },
    },
    ...(EDGE ? [] : [{ name: "webkit", use: { ...devices["Desktop Safari"] } }]),
  ],
  webServer: {
    command: `node scripts/write-synthetic-db.ts && vite build && node scripts/write-service-worker.ts && vite preview --port ${String(PORT)} --strictPort`,
    port: PORT,
    reuseExistingServer: false,
  },
});
