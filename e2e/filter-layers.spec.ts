// How the small panels, the full filter panel and the card take turns: one Escape closes one of them,
// one of the two large ones stands at a time, and the keyboard never lands under a full-screen panel.
import type { Locator, Page } from "@playwright/test";
import {
  test,
  expect,
  WIDE,
  PHONE,
  playerCard,
  openFilterPanel,
  filterPanel,
  loadDatabase,
  loadCareer,
  enlargeText,
  drawnBox,
  openColumns,
  expectCount,
  sequentially,
} from "./support.ts";

test.use(WIDE);

test("Escape closes the small panel first, then the card or the filter panel", async ({ page }) => {
  await loadDatabase(page);
  const age = page.locator(".filter-row").getByRole("button", { name: /^Wiek/u });
  await page.locator("tbody button.who").first().click();
  for (const layer of [playerCard(page), filterPanel(page)]) {
    /* oxlint-disable no-await-in-loop -- the second layer replaces the first */
    await expect(layer).toBeVisible();
    await age.click();
    await expect(age).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(age).toHaveAttribute("aria-expanded", "false");
    await expect(age).toBeFocused();
    await expect(layer).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(layer).toHaveCount(0);
    await openFilterPanel(page);
    /* oxlint-enable no-await-in-loop */
  }
});

test("a small panel closes when Tab leaves it", async ({ page }) => {
  await loadDatabase(page);
  const age = page.locator(".filter-row").getByRole("button", { name: /^Wiek/u });
  await age.click();
  await page.locator(".pop").getByLabel("do", { exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(age).toHaveAttribute("aria-expanded", "false");
  await expect(age).not.toBeFocused();
});

test("a field left by a press outside its panel still settles its value", async ({ page }) => {
  await loadDatabase(page);
  const row = page.locator(".filter-row");
  await row.getByRole("button", { name: "Wiek" }).click();
  // No player is this young: the field takes the lowest age there is.
  await page.locator(".pop").getByLabel("do", { exact: true }).fill("1");
  await page.locator("p.count").click();
  await expect(row.getByRole("button", { name: /^Wiek do 1\d/u })).toBeVisible();
});

test("the panel takes the keyboard and gives it back to its button", async ({ page }) => {
  await loadDatabase(page);
  const opener = page.getByRole("button", { name: /^Więcej filtrów/u });
  await opener.focus();
  await page.keyboard.press("Enter");
  await expect(filterPanel(page).getByRole("button", { name: "Zamknij" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
});

test("the position button says when the chosen positions are left out", async ({ page }) => {
  await loadDatabase(page);
  const panel = await openFilterPanel(page);
  await panel.getByRole("button", { name: "Bramkarz", exact: true }).click();
  const position = page.locator(".filter-row").getByRole("button", { name: /^Pozycja/u });
  await expect(position).toHaveText(/^Pozycja: \S+$/u);
  await panel.getByRole("checkbox", { name: "Wszystkie oprócz zaznaczonych" }).first().check();
  await expect(position).toHaveText(/^Pozycja: oprócz \S+$/u);
});

test("narrowing the window keeps the open sections of the panel", async ({ page }) => {
  await loadDatabase(page);
  const panel = await openFilterPanel(page);
  await panel.locator("summary").getByText("Sylwetka", { exact: true }).click();
  const section = panel.locator(".fold > details").filter({ hasText: "Sylwetka" });
  await expect(section).toHaveAttribute("open", "");
  await page.setViewportSize(PHONE.viewport);
  // The tabs under it stay usable, so it must not hide them from a screen reader.
  await expect(panel).not.toHaveAttribute("aria-modal");
  await expect(section).toHaveAttribute("open", "");
  // One history entry: the browser's back closes the panel and stays on the page.
  await page.goBack();
  await expect(panel).toHaveCount(0);
  await expectCount(page, "62 zawodników");
});

/** A panel is whole on screen and does not scroll sideways inside. */
const expectWholeInside = async (page: Page, panel: Locator) => {
  const viewport = page.viewportSize();
  if (viewport === null) throw new Error("no viewport");
  const box = await drawnBox(panel);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 0.5);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 0.5);
  expect(
    await panel.evaluate((element) => element.scrollWidth - element.clientWidth),
  ).toBeLessThanOrEqual(1);
};

test.describe("small panels inside the screen", () => {
  test("the Kolumny panel stays whole at 320 px, also with enlarged text", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 844 });
    await loadDatabase(page);
    let panel = await openColumns(page);
    await expectWholeInside(page, panel);
    expect((await drawnBox(panel)).x + (await drawnBox(panel)).width).toBeLessThanOrEqual(320.5);
    await page.getByRole("button", { name: "Kolumny", exact: true }).click();
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "32px";
    });
    panel = await openColumns(page);
    await expectWholeInside(page, panel);
  });

  test("the Kolumny and quick filter panels stay whole at 1000 px with enlarged text", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1000, height: 800 });
    await page.addInitScript(enlargeText);
    await loadCareer(page);
    const columns = await openColumns(page);
    await expectWholeInside(page, columns);
    await page.getByRole("button", { name: "Kolumny", exact: true }).click();
    const quicks = page.locator(".filter-row .quick");
    const count = await quicks.count();
    expect(count).toBeGreaterThan(0);
    await sequentially(
      Array.from({ length: count }, (_, index) => index),
      async (index) => {
        const quick = quicks.nth(index);
        const button = quick.locator("button.pill").first();
        await button.click();
        const pop = quick.locator(".pop");
        await expect(pop).toBeVisible();
        await expectWholeInside(page, pop);
        await button.click();
      },
    );
  });
});
