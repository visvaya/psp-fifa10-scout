// Axe in every view and over the open card and the filter panel, in both themes on a wide screen and a
// phone; and a keyboard path from the page start to the first player within fifteen Tab stops.
import type { Page } from "@playwright/test";
import {
  expect,
  expectNoAxeViolations,
  loadCareer,
  openFilterPanel,
  openView,
  playerCard,
  sequentially,
  test,
  WIDE,
} from "./support.ts";

const THEMES = ["light", "dark"] as const;
const PLACES = [
  { name: "wide", options: WIDE },
  { name: "phone", options: { viewport: { width: 390, height: 844 }, hasTouch: true } },
] as const;
const VIEWS = ["Zawodnicy", "Notatki", "Lista życzeń", "Mój klub", "Pliki"] as const;

const openFirstCard = async (page: Page) => {
  await page.locator("tbody button.who, .player-row").first().click();
  const card = playerCard(page);
  await expect(card).toBeVisible();
  return card;
};

for (const theme of THEMES) {
  for (const place of PLACES) {
    test.describe(`axe, ${theme} theme, ${place.name}`, () => {
      test.use(place.options);

      test("finds no violations in the views, the open card and the open filter panel", async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme: theme });
        await loadCareer(page);

        await sequentially(VIEWS, async (view) => {
          await openView(page, view);
          await expectNoAxeViolations(page);
        });

        await openView(page, "Zawodnicy");
        const card = await openFirstCard(page);
        await expectNoAxeViolations(page);
        await page.keyboard.press("Escape");
        await expect(card).toHaveCount(0);

        await openFilterPanel(page);
        await expectNoAxeViolations(page);
      });
    });
  }
}

/** Whether the keyboard is on a player's row button. */
const onPlayerRow = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const active = document.activeElement;
    return active instanceof HTMLElement && active.closest("tbody tr[aria-rowindex]") !== null;
  });

/** Presses Tab until the first player's row is focused, returning the number of stops used. */
async function tabsToFirstPlayer(page: Page, stops: number): Promise<number> {
  await page.keyboard.press("Tab");
  const next = stops + 1;
  if (await onPlayerRow(page)) return next;
  return next >= 20 ? next : tabsToFirstPlayer(page, next);
}

test.describe("keyboard path to the list", () => {
  test.use(WIDE);

  test("reaches the first player's button within 15 Tab stops through the skip link", async ({
    page,
  }) => {
    await loadCareer(page);
    await expect(page.getByRole("table")).toBeVisible();
    // Start the sequential focus order at the document start.
    await page.evaluate(() => {
      const { body } = document;
      body.setAttribute("tabindex", "-1");
      body.focus();
      body.removeAttribute("tabindex");
    });

    let stops = 0;
    await page.keyboard.press("Tab");
    stops += 1;
    const skip = page.getByRole("link", { name: "Przejdź do listy" });
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();
    const skipBox = await skip.boundingBox();
    expect(skipBox?.width ?? 0).toBeGreaterThan(40);
    expect(skipBox?.height ?? 0).toBeGreaterThan(20);

    await page.keyboard.press("Enter");
    await expect(page.locator("#players-list")).toBeFocused();

    stops = await tabsToFirstPlayer(page, stops);
    expect(stops).toBeLessThanOrEqual(15);
  });
});
