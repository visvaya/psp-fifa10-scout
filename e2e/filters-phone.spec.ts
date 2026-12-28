// The phone's filter row and full-screen filter panel: two rows above the table, the panel above the tab
// bar, the browser's back closing it, and the layout at 320 px, enlarged text and in landscape.
import type { Page } from "@playwright/test";
import {
  drawnBox,
  expect,
  expectCount,
  expectNoHorizontalOverflow,
  filterPanel,
  loadDatabase,
  openColumns,
  openFilters,
  PHONE,
  test,
} from "./support.ts";

test.use(PHONE);

const filterRow = (page: Page) => page.locator(".filter-row");

const panelOpen = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const state: unknown = history.state;
    return typeof state === "object" && state !== null && "layerOpen" in state
      ? Reflect.get(state, "layerOpen") === true
      : false;
  });

/** Opens the panel, then the browser's back closes it and the list stays. */
const openAndGoBack = async (page: Page) => {
  await openFilters(page);
  await expect.poll(async () => panelOpen(page)).toBe(true);
  await page.goBack();
  await expect(filterPanel(page)).toHaveCount(0);
  await expectCount(page, "62\u00a0zawodników");
};

test("phone rows: the search, Filtry and Kolumny on one row and the count with Sortuj next", async ({
  page,
}) => {
  await loadDatabase(page);
  expect(await filterRow(page).locator(".quick").count()).toBe(0);
  const [search, filters, columns, count, sort] = await Promise.all([
    drawnBox(page.getByRole("searchbox", { name: "Szukaj zawodnika" })),
    drawnBox(filterRow(page).getByRole("button", { name: /^Filtry/u })),
    drawnBox(filterRow(page).getByRole("button", { name: "Kolumny", exact: true })),
    drawnBox(page.locator("p.count")),
    drawnBox(page.getByLabel("Sortuj", { exact: true })),
  ]);
  expect(Math.abs(search.y - filters.y)).toBeLessThan(4);
  expect(Math.abs(search.y - columns.y)).toBeLessThan(8);
  expect(count.y).toBeGreaterThanOrEqual(search.y + search.height);
  expect(Math.abs(count.y + count.height / 2 - (sort.y + sort.height / 2))).toBeLessThan(4);
  expect(
    await page.evaluate(() => document.scrollingElement?.scrollWidth ?? 0),
  ).toBeLessThanOrEqual(390);
  // The narrowest phone keeps both rows within the screen, still two of them.
  await page.setViewportSize({ width: 320, height: 844 });
  await expectNoHorizontalOverflow(page);
  const narrow = await Promise.all([
    drawnBox(page.getByRole("searchbox", { name: "Szukaj zawodnika" })),
    drawnBox(filterRow(page).getByRole("button", { name: /^Filtry/u })),
    drawnBox(filterRow(page).getByRole("button", { name: "Kolumny", exact: true })),
    drawnBox(page.locator("p.count")),
  ]);
  const [searchBox, filtersBox, columnsBox, countBox] = narrow;
  expect(Math.abs(filtersBox.y - searchBox.y)).toBeLessThan(8);
  expect(Math.abs(columnsBox.y - filtersBox.y)).toBeLessThan(8);
  expect(countBox.y).toBeGreaterThan(searchBox.y + searchBox.height);
});

test("phone panel: fills the screen above the tab bar, keeps the count live and its dock in sight", async ({
  page,
}) => {
  await loadDatabase(page);
  const dialog = await openFilters(page);
  const [panelBox, tabsBox] = await Promise.all([
    drawnBox(dialog),
    drawnBox(page.getByRole("navigation", { name: "Główna" })),
  ]);
  expect(panelBox.x).toBeCloseTo(0, 0);
  expect(panelBox.y).toBeCloseTo(0, 0);
  expect(panelBox.width).toBeCloseTo(390, 0);
  expect(panelBox.y + panelBox.height).toBeLessThanOrEqual(tabsBox.y + 1);
  const show = dialog.getByRole("button", { name: "Pokaż 62 zawodników" });
  await expect(show).toBeInViewport();
  await dialog.getByRole("button", { name: "Napastnik", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Pokaż 8 zawodników" })).toBeVisible();
  await dialog.locator(".filter-panel-body").evaluate((body) => {
    body.scrollTo(0, body.scrollHeight);
  });
  await expect(show.or(dialog.getByRole("button", { name: /^Pokaż \d+/u }))).toBeInViewport();
  await dialog.getByRole("button", { name: "Zamknij" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Filtry (1)" })).toBeFocused();
});

/** One phone width: both the filter panel and the Kolumny panel stay inside the screen. */
const checkPanelsAtWidth = async (page: Page, width: number) => {
  await page.setViewportSize({ width, height: 844 });
  const dialog = await openFilters(page);
  const box = await drawnBox(dialog);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width);
  expect(box.y + box.height).toBeLessThanOrEqual(844);
  expect(await dialog.evaluate((p) => p.scrollWidth - p.clientWidth)).toBeLessThanOrEqual(0);
  await dialog.getByRole("button", { name: "Zamknij" }).click();
  const columns = await openColumns(page);
  const columnBox = await drawnBox(columns);
  expect(columnBox.x).toBeGreaterThanOrEqual(0);
  expect(columnBox.x + columnBox.width).toBeLessThanOrEqual(width);
  await page.getByRole("button", { name: "Kolumny", exact: true }).click();
  return box;
};

test("phone panel: stays whole inside 320 px and 390 px, and so does the Kolumny panel", async ({
  page,
}) => {
  await loadDatabase(page);
  expect((await checkPanelsAtWidth(page, 390)).width).toBeCloseTo(390, 0);
  expect((await checkPanelsAtWidth(page, 320)).width).toBeCloseTo(320, 0);
  await expectNoHorizontalOverflow(page);
});

test("phone panel: stays open across a visit to another tab and back", async ({ page }) => {
  await loadDatabase(page);
  const dialog = await openFilters(page);
  const tabs = page.getByRole("navigation", { name: "Główna" });
  await tabs.getByRole("button", { name: "Notatki", exact: true }).tap();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Notatki", level: 2 })).toBeVisible();
  await tabs.getByRole("button", { name: "Zawodnicy", exact: true }).tap();
  await expect(filterPanel(page)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Filtry", level: 2 })).toBeVisible();
});

test("phone panel: a focused field stays above the dock in landscape and with enlarged text", async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await loadDatabase(page);
  let dialog = await openFilters(page);
  await dialog.getByText("Transfer", { exact: true }).click();
  const years = dialog.getByRole("group", { name: "Lata kontraktu" }).getByLabel("od");
  // A number field on a phone is at least 16 px, so iOS does not zoom the page into it.
  expect(await years.evaluate((input) => getComputedStyle(input).fontSize)).toBe("16px");
  await years.focus();
  await expect(years).toBeInViewport();
  const [fieldBox, dockBox] = await Promise.all([
    drawnBox(years),
    drawnBox(dialog.locator(".dock")),
  ]);
  expect(fieldBox.y + fieldBox.height).toBeLessThanOrEqual(dockBox.y + 1);
  await expectNoHorizontalOverflow(page);
  await dialog.getByRole("button", { name: "Zamknij" }).click();

  // 320 px with the root text twice as large.
  await page.setViewportSize({ width: 320, height: 844 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "32px";
  });
  dialog = await openFilters(page);
  await dialog.getByText("Sylwetka", { exact: true }).click();
  const weight = dialog.getByRole("group", { name: "Waga (kg)" }).getByLabel("od");
  await weight.focus();
  await expect(weight).toBeVisible();
  const [weightBox, phoneDock, headBox] = await Promise.all([
    drawnBox(weight),
    drawnBox(dialog.locator(".dock")),
    drawnBox(dialog.locator(".filter-panel-head")),
  ]);
  expect(weightBox.y).toBeGreaterThanOrEqual(headBox.y + headBox.height - 1);
  expect(weightBox.y + weightBox.height).toBeLessThanOrEqual(phoneDock.y + 1);
  expect(await weight.evaluate((input) => getComputedStyle(input).fontSize)).toBe("32px");
  expect(
    await dialog.evaluate((p) => {
      const body = p.querySelector(".filter-panel-body");
      return Math.max(
        p.scrollWidth - p.clientWidth,
        body === null ? 0 : body.scrollWidth - body.clientWidth,
      );
    }),
  ).toBeLessThanOrEqual(1);
  await expectNoHorizontalOverflow(page);
  await dialog.getByRole("button", { name: "Zamknij" }).click();
  await expectNoHorizontalOverflow(page);
  await page.setViewportSize({ width: 844, height: 390 });
  await expectNoHorizontalOverflow(page);
});

/** One closing button takes its pushed history entry back with history.back(). */
const closeButtonRemovesEntry = async (page: Page, close: string) => {
  const dialog = await openFilters(page);
  await expect.poll(async () => panelOpen(page)).toBe(true);
  await dialog.getByRole("button", { name: close }).click();
  await expect(filterPanel(page)).toHaveCount(0);
  await expect.poll(async () => panelOpen(page)).toBe(false);
  await expectCount(page, "62\u00a0zawodników");
};

test("browser back: closes the panel twice in a row, and a button removes its entry", async ({
  page,
}) => {
  await loadDatabase(page);
  await expectCount(page, "62\u00a0zawodników");
  await openAndGoBack(page);
  await openAndGoBack(page);
  await expect(filterPanel(page)).toHaveCount(0);
  // Closing by the button takes the pushed entry back with history.back().
  await closeButtonRemovesEntry(page, "Zamknij");
  await expect(filterPanel(page)).toHaveCount(0);
  await closeButtonRemovesEntry(page, "Pokaż 62 zawodników");
  await expect(filterPanel(page)).toHaveCount(0);
});

test("browser back: leaves no dead step after a reload with the panel open", async ({ page }) => {
  await loadDatabase(page);
  await openFilters(page);
  await expect.poll(async () => panelOpen(page)).toBe(true);
  await page.reload();
  await expect(filterPanel(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Filtry/u })).toBeVisible();
  await expectCount(page, "62\u00a0zawodników");
  // The panel's entry goes with it, so back would leave the page; a new open and back closes the panel.
  await expect.poll(() => page.evaluate(() => "layerOpen" in Object(history.state))).toBe(false);
  await openAndGoBack(page);
});

test("the list under the filters takes no focus, and takes it again after them", async ({
  page,
}) => {
  await loadDatabase(page);
  const panel = await openFilters(page);
  await expect(page.locator(".results")).toHaveAttribute("inert", "");
  await page.keyboard.press("Shift+Tab");
  expect(await page.evaluate(() => document.activeElement?.closest(".results"))).toBeNull();
  await panel.getByRole("button", { name: "Zamknij" }).click();
  await expect(page.locator(".results")).not.toHaveAttribute("inert");
  await expect(page.getByRole("button", { name: /^Filtry/u })).toBeFocused();
});
