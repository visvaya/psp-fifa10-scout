import { chooseColumn, expect, loadCareer, test } from "./support.ts";

/** The texts of the cells whose text does not fit. */
const cutTexts = (cells: readonly Element[]) =>
  cells.filter((cell) => cell.scrollWidth > cell.clientWidth).map((cell) => cell.textContent);

test.describe("table column widths", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  // The columns share no spare width here, so an amount measured too narrow would end in an ellipsis.
  test("show whole prices when the columns fill the table", async ({ page }) => {
    await loadCareer(page);
    // More columns than fit the wide screen, so the table scrolls sideways and shares no spare width.
    await chooseColumn(page, "Liga");
    await chooseColumn(page, "Kontrakt do");
    await chooseColumn(page, "Zarobki rynkowe (szacunkowe) (€)");
    await page.getByRole("button", { name: "Kolumny", exact: true }).click();
    await page
      .getByRole("columnheader", { name: /^Cena \(€\)/u })
      .getByRole("button")
      .click();
    const prices = page.locator("tbody td.num").filter({ hasText: /\d\u00a0\d{3}\u00a0\d{3}$/u });
    await expect(prices.first()).toBeVisible();
    const cut = await prices.evaluateAll(cutTexts);
    expect(cut).toEqual([]);
    const table = page.locator(".table-scroll");
    expect(await table.evaluate((list) => list.scrollWidth > list.clientWidth)).toBe(true);
  });
});
