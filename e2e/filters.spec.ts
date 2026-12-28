// The filters above the table: the wide quick filters and their small panels, the full filter panel, its
// counts and dock, the chips that stay for the other filters, and the panel's state across views.
import type { Page } from "@playwright/test";
import {
  drawnBox,
  expect,
  expectCount,
  filterPanel,
  loadCareer,
  loadDatabase,
  openFilterPanel,
  openView,
  playerCard,
  test,
  WIDE,
} from "./support.ts";

test.use(WIDE);

const quickRow = (page: Page) => page.locator(".filter-row");
const quick = (page: Page, name: string | RegExp) =>
  quickRow(page).getByRole("button", { name, exact: typeof name === "string" });
const middle = (box: { y: number; height: number } | null) =>
  (box?.y ?? 0) + (box?.height ?? 0) / 2;

const openQuick = async (page: Page, name: string) => {
  await quick(page, name).click();
};

test("quick filters: the row's buttons depend on the potential and the career", async ({
  page,
}) => {
  await loadDatabase(page);
  await expect(quick(page, "Pozycja")).toBeVisible();
  await expect(quick(page, "Wiek")).toBeVisible();
  await expect(quick(page, "OVR")).toBeVisible();
  await expect(quick(page, /^Szczyt/u)).toHaveCount(0);
  await expect(quick(page, /^Potencjał/u)).toHaveCount(0);
  await expect(quick(page, /^Cena/u)).toHaveCount(0);
  await expect(quick(page, "Bez mojego klubu")).toHaveCount(0);
  await expect(quickRow(page).locator(".quick")).toHaveCount(3);
});

test("quick filters: a range panel names its bounds and closes on Escape or outside", async ({
  page,
}) => {
  await loadDatabase(page);
  const row = quickRow(page);
  await openQuick(page, "Wiek");
  const age = row.getByRole("group", { name: "Wiek", exact: true });
  await expect(age).toBeVisible();
  await age.getByLabel("do", { exact: true }).fill("25");
  await expectCount(page, "34\u00a0zawodników");
  const agePill = quick(page, "Wiek do 25");
  await expect(agePill).toHaveAttribute("aria-expanded", "true");
  // The selected background marks a set filter.
  await expect(agePill).toHaveCSS("background-color", "rgb(220, 235, 224)");
  await row.getByLabel("do", { exact: true }).press("Escape");
  await expect(age).toBeHidden();
  await expect(agePill).toBeFocused();
  // A press outside closes it too.
  await agePill.click();
  await expect(age).toBeVisible();
  await page.locator("p.count").click();
  await expect(age).toBeHidden();
  await openQuick(page, "OVR");
  const ovr = row.getByRole("group", { name: "OVR", exact: true });
  await ovr.getByLabel("od", { exact: true }).fill("70");
  await ovr.getByLabel("do", { exact: true }).fill("80");
  await expect(quick(page, "OVR 70 do 80")).toBeVisible();
  await page.keyboard.press("Escape");
  await openQuick(page, "Pozycja");
  const group = row.getByRole("group", { name: "Pozycje", exact: true });
  await group.getByRole("button", { name: "Środkowy obrońca", exact: true }).click();
  await group.getByRole("button", { name: "Ofensywny pomocnik", exact: true }).click();
  await expect(quick(page, "Pozycja: ŚO, OP")).toBeVisible();
  await page.keyboard.press("Escape");
});

test("quick filters: a filter in the row is not repeated as a chip, and clear removes all", async ({
  page,
}) => {
  await loadDatabase(page);
  await openQuick(page, "Wiek");
  await quickRow(page)
    .getByRole("group", { name: "Wiek", exact: true })
    .getByLabel("do", { exact: true })
    .fill("25");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("list", { name: "Aktywne filtry" })).toHaveCount(0);
  // Another filter gets its chip; clear removes all of them.
  const panel = await openFilterPanel(page);
  await panel.getByText("Cechy", { exact: true }).click();
  await panel
    .getByRole("group", { name: "Drybler techniczny", exact: true })
    .getByRole("button", { name: "tak" })
    .click();
  const chips = page.getByRole("list", { name: "Aktywne filtry" }).getByRole("button");
  await expect(chips).toHaveText(["Drybler techniczny: tak×"]);
  const clear = page
    .locator(".results-bar")
    .getByRole("button", { name: "Wyczyść filtry", exact: true });
  await clear.click();
  await expect(quick(page, "Wiek")).toBeVisible();
  await expect(quick(page, "Pozycja")).toBeVisible();
  await expectCount(page, "62\u00a0zawodników");
  await expect(page.getByRole("list", { name: "Aktywne filtry" })).toHaveCount(0);
  await expect(clear).toHaveCount(0);
});

test("quick filters: without a career the row offers the potential while potential shows", async ({
  page,
}) => {
  await loadDatabase(page);
  const panel = await openFilterPanel(page);
  await panel.getByRole("checkbox", { name: "Pokaż potencjał" }).check();
  await panel.getByRole("button", { name: "Zamknij" }).click();
  await expect(quick(page, /^Potencjał/u)).toBeVisible();
  await expect(quick(page, /^Szczyt/u)).toHaveCount(0);
  await openQuick(page, "Potencjał");
  await quickRow(page)
    .getByRole("group", { name: "Potencjał", exact: true })
    .getByLabel("od", { exact: true })
    .fill("80");
  await expect(quick(page, /^Potencjał od/u)).toBeVisible();
  await page.keyboard.press("Escape");
});

test("quick filters: with a career the row offers the peak, the price and my club", async ({
  page,
}) => {
  await loadCareer(page);
  await expect(quick(page, /^Cena/u)).toBeVisible();
  await expect(quick(page, /^Szczyt/u)).toHaveCount(0);
  const panel = await openFilterPanel(page);
  await panel.getByRole("checkbox", { name: "Pokaż potencjał" }).check();
  await panel.getByRole("button", { name: "Zamknij" }).click();
  await expect(quick(page, /^Szczyt/u)).toBeVisible();
  await expect(quick(page, /^Potencjał/u)).toHaveCount(0);
});

test("quick filters: the my club toggle and the price work with a career", async ({ page }) => {
  await loadCareer(page);
  const row = quickRow(page);
  const mine = row.getByRole("button", { name: "Bez mojego klubu", exact: true });
  await expect(mine).toBeVisible();
  await mine.click();
  await expect(mine).toHaveAttribute("aria-pressed", "true");
  await expect(mine).toHaveCSS("background-color", "rgb(220, 235, 224)");
  await expectCount(page, "41\u00a0zawodników");
  await mine.click();
  await expectCount(page, "62\u00a0zawodników");
  await openQuick(page, "Cena");
  await row.getByRole("group", { name: "Cena (€)", exact: true }).getByLabel("od").fill("1");
  await expect(quick(page, /^Cena od 1/u)).toBeVisible();
  await page.keyboard.press("Escape");
});

test("full panel: takes the card's place at 400 px, gives the table its width back and survives a view visit", async ({
  page,
}) => {
  await loadDatabase(page);
  const tableWidth = async () => (await drawnBox(page.locator(".scroll"))).width;
  const closed = await tableWidth();
  const panel = await openFilterPanel(page);
  expect((await drawnBox(panel)).width).toBeCloseTo(400, 0);
  expect(await tableWidth()).toBeLessThan(closed);
  await openView(page, "Notatki");
  await expect(filterPanel(page)).toHaveCount(0);
  await openView(page, "Zawodnicy");
  await expect(panel).toBeVisible();
  // A card opened from the table closes the panel.
  await page.locator("tbody tr[aria-rowindex] button.who").first().click();
  await expect(playerCard(page)).toBeVisible();
  await expect(filterPanel(page)).toHaveCount(0);
  // And the panel closes the card.
  await openFilterPanel(page);
  await expect(playerCard(page)).toHaveCount(0);
  await expect(panel.getByRole("button", { name: "Zamknij" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(filterPanel(page)).toHaveCount(0);
});

test("full panel: switches first, range on one line, pressed chips and section counts", async ({
  page,
}) => {
  await loadDatabase(page);
  const panel = await openFilterPanel(page);
  const first = panel.locator(".filter-form > *").first();
  await expect(first.getByRole("checkbox", { name: "Pokaż potencjał" })).toBeVisible();
  await panel.getByRole("button", { name: "Bramkarz", exact: true }).click();
  const age = panel.getByRole("group", { name: "Wiek", exact: true });
  await age.getByLabel("do", { exact: true }).fill("25");
  const [label, min, max] = await Promise.all([
    age.locator(".field-legend").boundingBox(),
    age.getByLabel("od", { exact: true }).boundingBox(),
    age.getByLabel("do", { exact: true }).boundingBox(),
  ]);
  expect(Math.abs(middle(label) - middle(min))).toBeLessThan(6);
  expect(Math.abs((min?.y ?? 0) - (max?.y ?? 0))).toBeLessThan(2);
  const basic = panel.locator(".fold > details").filter({ hasText: "Podstawowe" });
  // The search stands above the list, not in the section, so it does not count there.
  const search = page.getByRole("searchbox", { name: "Szukaj zawodnika" });
  await search.fill("a");
  await expect(page.locator(".count")).not.toHaveText(/^62\s/u);
  await expect(basic.locator("summary")).toHaveAccessibleName("Podstawowe ustawione filtry: 2");
  await search.fill("");
  await expect(basic.locator(".filter-count")).toHaveText("2");
  await panel.getByText("Cechy", { exact: true }).click();
  const trait = panel.getByRole("group", { name: "Drybler techniczny", exact: true });
  await expect(trait.getByRole("button")).toHaveText(["obojętne", "tak", "nie"]);
  await trait.getByRole("button", { name: "tak" }).click();
  await expect(trait.getByRole("button", { name: "tak" })).toHaveAttribute("aria-pressed", "true");
  await expect(
    panel.locator(".fold > details").filter({ hasText: "Cechy" }).locator(".filter-count"),
  ).toHaveText("1");
  await panel.locator(".filter-panel-body").evaluate((body) => {
    body.scrollTo(0, body.scrollHeight);
  });
  const dock = panel.locator(".dock");
  await expect(dock.getByRole("button", { name: "Cofnij" })).toBeInViewport();
  await expect(dock.getByRole("button", { name: "Resetuj" })).toBeInViewport();
  await expect(dock.getByRole("button", { name: "Gotowe", exact: true })).toBeInViewport();
});

test("full panel: the count in its button and Gotowe closing it", async ({ page }) => {
  await loadDatabase(page);
  await openQuick(page, "Wiek");
  await quickRow(page)
    .getByRole("group", { name: "Wiek", exact: true })
    .getByLabel("do", { exact: true })
    .fill("25");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Więcej filtrów (1)" })).toBeVisible();
  await page.getByRole("button", { name: "Więcej filtrów (1)" }).click();
  const panel = filterPanel(page);
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: "Gotowe", exact: true }).click();
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Więcej filtrów/u })).toBeFocused();
});
