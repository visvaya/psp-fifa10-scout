import type { Page } from "@playwright/test";
import {
  drawnBox,
  enlargeText,
  expect,
  filterByAttributes,
  loadDatabase,
  openFilters,
  PHONE,
  pinnedWidth,
  scrollLeftOf,
  scrollToEnd,
  showPotential,
  test,
} from "./support.ts";

/** The players whose names hold a text, with four columns beside them that the list scrolls through. */
const showNamed = async (page: Page, name: string) => {
  await loadDatabase(page);
  await filterByAttributes(page, "Przyspieszenie", "Szybkość", "Drybling", "Wytrzymałość");
  const dialog = await openFilters(page);
  await dialog.getByRole("searchbox", { name: "Nazwisko" }).fill(name);
  await dialog.getByRole("button", { name: "Zamknij" }).click();
};

test.describe("phone name column", () => {
  test.use(PHONE);

  // The first column is pinned: it keeps its width while the columns scroll under it on the right, the
  // measured widths sliding along.
  test("pins the first column while the other columns scroll under it", async ({ page }) => {
    await loadDatabase(page);
    await showPotential(page);
    await filterByAttributes(page, "Szybkość", "Drybling");
    const row = page.locator(".player-row").first();
    const frame = page.locator(".phone-list");
    await expect(frame).toHaveAttribute("data-more");
    const name = row.locator(".player-row-text");
    const before = await drawnBox(name);
    expect(before.x).toBeCloseTo(0, 0);
    expect(before.width).toBeCloseTo(await pinnedWidth(page), 0);
    const firstCell = row.locator(".player-row-cell").first();
    const cellBefore = await drawnBox(firstCell);
    await page.locator(".scroll").evaluate((element) => {
      element.scrollTo(30, 0);
    });
    await expect.poll(async () => (await drawnBox(firstCell)).x).toBeCloseTo(cellBefore.x - 30, 0);
    const mid = await drawnBox(name);
    expect(mid.x).toBeCloseTo(0, 0);
    expect(mid.width).toBeCloseTo(before.width, 0);
    await page.locator(".scroll").evaluate(scrollToEnd);
    await expect(row.locator(".player-row-cell").last()).toBeInViewport();
    await expect(frame).not.toHaveAttribute("data-more");
    expect(await page.locator(".scroll").evaluate(scrollLeftOf)).toBeGreaterThan(0);
    const after = await drawnBox(name);
    expect(after.x).toBeCloseTo(0, 0);
    expect(after.width).toBeCloseTo(before.width, 0);
  });
});

test.describe("phone name forms", () => {
  test.use(PHONE);

  // A long name gives its first name as an initial at once, keeping the whole name for screen readers.
  test("gives a long name its initial and keeps the full name for screen readers", async ({
    page,
  }) => {
    await showNamed(page, "bardzo");
    const row = page.locator(".player-row", { hasText: "Bardzo-Długie" });
    await expect(row.locator(".player-row-name")).toHaveAttribute("data-fit", "short");
    await expect(row.locator(".player-row-name-short")).toBeVisible();
    await expect(row.locator(".player-row-name-short")).toHaveText(/^G\. Numer 9 Bardzo/u);
    await expect(row).toHaveAccessibleName(/^Gracz Numer 9 Bardzo-Długie/u);
  });

  // A name that fits the pinned column keeps its whole form.
  test("keeps a name that fits whole", async ({ page }) => {
    await showNamed(page, "numer 20");
    const row = page.locator(".player-row", { hasText: "Gracz Numer 20" });
    await expect(row.locator(".player-row-name-full")).toBeVisible();
    await expect(row.locator(".has-initial[data-fit='short']")).toHaveCount(0);
  });
});

test.describe("phone marks in the pinned column", () => {
  test.use({ ...PHONE, viewport: { width: 800, height: 844 } });

  // The own list's star stands before the name, in the pinned first column, and the full name stays
  // there for screen readers.
  test("puts the own list's star left of the name without cutting the row", async ({ page }) => {
    await showNamed(page, "bardzo");
    const row = page.locator(".player-row", { hasText: "Bardzo-Długie" });
    await row.click();
    await page.getByRole("button", { name: "Dodaj do twojej listy w narzędziu" }).click();
    await page.keyboard.press("Escape");
    await expect(row.locator(".mark.star")).toBeVisible();
    await expect(row).toHaveAccessibleName(/na twojej liście w\snarzędziu/u);
    const [star, name] = await Promise.all([
      drawnBox(row.locator(".mark.star")),
      drawnBox(row.locator(".player-row-name")),
    ]);
    expect(star.x + star.width).toBeLessThanOrEqual(name.x);
    expect(
      await row
        .locator(".player-row-text")
        .evaluate((cell) => cell.scrollWidth <= cell.clientWidth),
    ).toBe(true);
  });
});

test.describe("phone name forms with enlarged text", () => {
  test.use({ ...PHONE, viewport: { width: 320, height: 1400 } });

  // With twice the text at 320 px the pinned column narrows to 60 % of the screen, so a shorter name
  // gives its first name as an initial too, the whole name kept for screen readers.
  test("gives a shorter name its initial once the text no longer fits", async ({ page }) => {
    await page.addInitScript(enlargeText);
    await showNamed(page, "numer 20");
    const row = page.locator(".player-row", { hasText: "Gracz Numer 20" });
    const name = row.locator(".player-row-name");
    await expect(name).toHaveAttribute("data-fit", "short");
    await expect(row.locator(".player-row-name-short")).toBeVisible();
    await expect(row).toHaveAccessibleName(/^Gracz Numer 20/u);
  });
});
