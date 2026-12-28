import { expect, loadCareer, test } from "./support.ts";

/** The texts of the cells whose text does not fit. */
const cutTexts = (cells: readonly Element[]) =>
  cells.filter((cell) => cell.scrollWidth > cell.clientWidth).map((cell) => cell.textContent);

test.describe("table column widths", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  // The columns share no spare width here, so an amount measured too narrow would end in an ellipsis.
  test("show whole prices when the columns fill the table", async ({ page }) => {
    await loadCareer(page);
    await page.getByLabel("Sortuj według").selectOption({ label: "Cena" });
    const prices = page.locator("tbody td.num").filter({ hasText: /\d\u00a0\d{3}\u00a0\d{3}$/u });
    await expect(prices.first()).toBeVisible();
    const cut = await prices.evaluateAll(cutTexts);
    expect(cut).toEqual([]);
    const table = page.locator(".table-scroll");
    expect(await table.evaluate((list) => list.scrollWidth > list.clientWidth)).toBe(true);
  });
});
