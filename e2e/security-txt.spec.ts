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
  const response = await page.goto(PATH);
  expect(response?.fromServiceWorker()).toBe(true);
  expect(response?.headers()["content-type"]).toMatch(/^text\/plain/);
  await expect(page.locator("body")).toContainText("Contact: https://");
});
