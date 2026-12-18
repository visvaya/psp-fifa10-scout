import { expect, test } from "./support.ts";

/** The security contact (RFC 9116) is served as plain text, also from the worker's stored copy. */

const PATH = "/.well-known/security.txt";

test("serves the security contact as plain text", async ({ request }) => {
  const response = await request.get(PATH);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toMatch(/^text\/plain/);
  expect(await response.text()).toMatch(/^Contact: https:\/\//m);
});

test("the worker keeps serving the security contact as plain text", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  // Read from the page: WebKit's own viewer of a plain text file adds a style that the policy blocks.
  const answered = page.waitForResponse(`**${PATH}`);
  const text = await page.evaluate(async (path) => (await fetch(path)).text(), PATH);
  const response = await answered;
  expect(response.fromServiceWorker()).toBe(true);
  expect(response.headers()["content-type"]).toMatch(/^text\/plain/);
  expect(text).toContain("Contact: https://");
});
