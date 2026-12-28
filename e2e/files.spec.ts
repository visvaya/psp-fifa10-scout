// The files view: first run's three steps, the loaded cards in two columns (one on a phone), the quiet
// delete question with focus back on cancel, keyboard focus on the file labels and the empty live regions.
import type { Locator, Page } from "@playwright/test";
import { SYNTHETIC_DB_PATH } from "../scripts/write-synthetic-db.ts";
import { expect, loadCareer, openView, PHONE, pickGame, test } from "./support.ts";

const CARD_TITLES = ".files-grid > .step > h3, .files-grid > .step > .heading-help > h3";

const cardBoxes = (page: Page) =>
  page.locator(".files-grid > .step").evaluateAll((cards) =>
    cards.map((card) => {
      const box = card.getBoundingClientRect();
      return { x: Math.round(box.x), y: Math.round(box.y) };
    }),
  );

const columnCount = (page: Page) =>
  page.locator(".files-grid").evaluate((grid) => {
    const columns = getComputedStyle(grid).gridTemplateColumns;
    return columns === "none" ? 1 : columns.split(" ").length;
  });

const expectEmptyStatus = async (page: Page, selector: string) => {
  const region = page.locator(selector);
  await expect(region).toBeEmpty();
  const style = await region.evaluate((element) => {
    const shown = getComputedStyle(element);
    return [shown.display, shown.paddingTop, shown.borderTopWidth];
  });
  expect(style).toEqual(["block", "0px", "0px"]);
};

const expectLabelFocus = async (page: Page, id: string) => {
  const input = page.locator(`#${id}`);
  await expect(input).toBeEnabled();
  await input.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(input).toBeFocused();
  const outline = await page.locator(`label[for="${id}"]`).evaluate((label) => {
    const style = getComputedStyle(label);
    return [style.outlineStyle, style.outlineWidth];
  });
  expect(outline).toEqual(["solid", "3px"]);
};

const removeButton = (page: Page): Locator =>
  page.getByRole("button", { name: "Usuń zapis kariery" });

test.describe("first run", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("shows three cards with the game first and no navigation", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Wczytaj pliki" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Główna" })).toHaveCount(0);
    await expect(page.locator(CARD_TITLES)).toHaveText([
      "Plik gry",
      "Zapis kariery (opcjonalnie)",
      "Aplikacja",
    ]);
    await expect(page.getByText("Język i waluta")).toHaveCount(0);
    expect(await columnCount(page)).toBe(2);
  });

  test("keeps the empty notice regions in the accessibility tree", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("status")).toHaveCount(2);
    await expectEmptyStatus(page, ".update-prompt");
    await expectEmptyStatus(page, ".storage-notice");
  });

  test("reaches each file input from the keyboard with a focus ring on its label", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator("#game-file")).toBeEnabled();
    await expectLabelFocus(page, "game-file");
    await expectLabelFocus(page, "save-file");
  });
});

test.describe("with a loaded game", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("shows the four cards in two columns and the main action", async ({ page }) => {
    await page.goto("/");
    await pickGame(page, SYNTHETIC_DB_PATH);
    await expect(page.getByRole("heading", { name: "Pliki", exact: true })).toBeVisible();
    await expect(page.locator(CARD_TITLES)).toHaveText([
      "Plik gry",
      "Zapis kariery (opcjonalnie)",
      "Język i waluta",
      "Aplikacja",
    ]);
    await expect(page.getByText(/^Wczytano: /u)).toBeVisible();
    await expect(page.getByRole("button", { name: /^Pokaż zawodników \(/u })).toBeVisible();
    const boxes = await cardBoxes(page);
    expect(boxes).toHaveLength(4);
    expect(boxes[0]?.y).toBe(boxes[1]?.y);
    expect(boxes[2]?.y).toBe(boxes[3]?.y);
    expect(boxes[2]?.y).toBeGreaterThan(boxes[0]?.y ?? 0);
    expect(boxes[0]?.x).not.toBe(boxes[1]?.x);
  });

  test("asks before forgetting the career save and returns the focus on cancel", async ({
    page,
  }) => {
    await loadCareer(page);
    await openView(page, "Pliki");
    const summary = page.getByText(/^Kariera: /u);
    await expect(summary).toBeVisible();
    const remove = removeButton(page);
    await remove.click();
    await expect(page.getByText("Usunąć zapis kariery?")).toBeVisible();
    const confirm = page.getByRole("button", { name: "Usuń", exact: true });
    await expect(confirm).toBeFocused();
    await page.getByRole("button", { name: "Anuluj" }).click();
    await expect(page.getByText("Usunąć zapis kariery?")).toHaveCount(0);
    await expect(summary).toBeVisible();
    await expect(remove).toBeFocused();
    await remove.click();
    await confirm.click();
    await expect(summary).toBeHidden();
  });
});

test.describe("phone", () => {
  test.use(PHONE);

  test("shows first run's three cards in one column", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".files-grid > .step")).toHaveCount(3);
    expect(await columnCount(page)).toBe(1);
  });

  test("shows the loaded cards in one column", async ({ page }) => {
    await page.goto("/");
    await pickGame(page, SYNTHETIC_DB_PATH);
    await expect(page.locator(".files-grid > .step")).toHaveCount(4);
    const boxes = await cardBoxes(page);
    expect(new Set(boxes.map((box) => box.x)).size).toBe(1);
    expect(await columnCount(page)).toBe(1);
  });
});
