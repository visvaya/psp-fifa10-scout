// Fails a test on console.error or console.warn output it did not expect: a warning that only scrolls past in
// the test log is read by nobody. A test that expects the output replaces the method with a spy.
import { format } from "node:util";
import { afterAll, afterEach } from "vitest";

const unexpected: string[] = [];

const guardConsole = () => {
  for (const method of ["error", "warn"] as const) {
    console[method] = (...values: unknown[]) => {
      unexpected.push(`console.${method}: ${format(...values)}`);
    };
  }
};

const failOnOutput = () => {
  // Again after every test, so a spy one test leaves behind does not blind the rest of the file.
  guardConsole();
  const found = unexpected.splice(0);
  if (found.length > 0) throw new Error(`Unexpected console output:\n${found.join("\n")}`);
};

guardConsole();
afterEach(failOnOutput);
// Output after the last test: an afterAll hook, a late timer.
afterAll(failOnOutput);
