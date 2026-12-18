import type { Page } from "@playwright/test";
import { expect, PHONE, test } from "./support.ts";

/**
 * An old browser: the app's script cannot run, so the page says why and still shows its description.
 * It is simulated as the notice's own check sees it (a regular expression without lookbehind) with the
 * script bundles blocked, because in a real old browser the module fails to parse and nothing runs.
 */

const NOTICE = "Ta przeglądarka jest za stara, żeby uruchomić narzędzie";

const simulateOldBrowser = async (page: Page) => {
  await page.addInitScript(() => {
    const Native = RegExp;
    // A regular expression the old engine cannot parse.
    window.RegExp = new Proxy(Native, {
      construct: (target, args: [string, string?]) => {
        if (args[0].includes("(?<")) throw new SyntaxError("Invalid regular expression");
        return Reflect.construct(target, args);
      },
    });
  });
  await page.route(/\/assets\/.+\.js$/, (route) => route.abort());
};

/** The elements of the main part that hold text and are fully transparent. */
const invisibleText = (page: Page) =>
  page.locator("main").evaluate((main) =>
    [...main.querySelectorAll("*")]
      .filter((element) => element.textContent.trim() !== "")
      .filter((element) => Number(getComputedStyle(element).opacity) === 0)
      .map((element) => element.tagName),
  );

for (const [name, viewport] of [
  ["phone", PHONE.viewport],
  ["desktop", { width: 1280, height: 800 }],
] as const) {
  test(`an old browser shows the notice and the description on a ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await simulateOldBrowser(page);
    await page.goto("/");
    await expect(page.getByRole("status").filter({ hasText: NOTICE })).toBeVisible();
    await expect(page.getByRole("heading", { name: "O narzędziu" })).toBeVisible();
    // The loading line and the placeholders would promise an app that never comes.
    await expect(page.getByText("Wczytywanie…")).toBeHidden();
    expect(await invisibleText(page)).toEqual([]);
  });
}

test("a current browser does not show the notice", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByLabel("Wybierz obraz ISO lub fifa.db")).toBeEnabled();
  await expect(page.getByText(NOTICE)).toBeHidden();
});
