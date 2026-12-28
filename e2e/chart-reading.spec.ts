// Reading the large development chart at an age (owner, 2026-11-13): a finger or the mouse along the
// chart, or the keys, show its value at that age under it.
import type { Locator, Page } from "@playwright/test";
import {
  drawnBox,
  expect,
  expectNoAxeViolations,
  loadDatabase,
  playerCard,
  showPotential,
  test,
  WIDE,
} from "./support.ts";

/** Reads the chart from its start to its end, by pointer and keys, and returns the slider and words. */
const readChart = async (page: Page, chart: Locator, hint: RegExp) => {
  const reading = chart.getByRole("slider", { name: "Wiek na wykresie" });
  const words = chart.locator(".chart-reading");
  await expect(words).toHaveText(hint);
  await expect(chart.locator(".reading-mark")).toHaveCount(0);
  const box = await drawnBox(reading);
  await page.mouse.click(box.x + 1, box.y + box.height / 2);
  await expect(words).toHaveText(/^w\swieku 15\slat: poziom \d+$/u);
  await expect(chart.locator(".reading-mark")).toHaveCount(1);
  await expect(reading).toBeFocused();
  await reading.press("End");
  await expect(words).toHaveText(/^w\swieku 45\slat: poziom \d+, po końcu kariery$/u);
  return { reading };
};

test.describe("chart reading", () => {
  test.use(WIDE);

  test("reads the chart at an age by pointer and by keys", async ({ page }) => {
    await loadDatabase(page);
    await showPotential(page);
    await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill("brozek");
    await page.getByRole("button", { name: "Paweł Brożek" }).click();
    await page.getByRole("button", { name: "Powiększ wykres: Paweł Brożek" }).click();
    const chart = page.getByRole("dialog", { name: "Krzywa rozwoju: Paweł Brożek" });
    // At the plot's left edge: the first age of the synthetic curve.
    const { reading } = await readChart(page, chart, /^Przesuń palcem/u);
    await reading.press("ArrowLeft");
    await expect(reading).toHaveAttribute(
      "aria-valuetext",
      /^w\swieku 44\slata: poziom \d+, po końcu kariery$/u,
    );
    await expect(reading).toHaveAttribute("aria-valuenow", "44");
    await expectNoAxeViolations(page);
    // A click inside the dialog leaves it open, one outside closes it and leaves the card.
    await chart.getByRole("heading", { level: 2 }).click();
    await expect(chart).toBeVisible();
    await page.mouse.click(8, 400);
    await expect(chart).toHaveCount(0);
    await expect(playerCard(page, "Paweł Brożek")).toBeVisible();
  });

  // The compact chart on the card reads at an age by the same slider, by pointer and keys.
  test("reads the compact chart on the card by pointer and keys", async ({ page }) => {
    await loadDatabase(page);
    await showPotential(page);
    await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill("brozek");
    await page.getByRole("button", { name: "Paweł Brożek" }).click();
    const chart = playerCard(page, "Paweł Brożek").locator(".card-chart");
    const { reading } = await readChart(page, chart, /^Przesuń po wykresie$/u);
    await expect(reading).toHaveAttribute("aria-valuenow", "45");
    await expect(chart.locator(".chart-label")).toHaveCount(2);
    await expectNoAxeViolations(page);
  });
});
