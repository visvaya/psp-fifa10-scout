// The table's columns and sorting around it: the "Kolumny" panel, the phone's pins and "Sortuj" list,
// the sorted heads and the open row.
import type { Locator, Page } from "@playwright/test";
import {
  chooseColumn,
  drawnBox,
  expect,
  expectCount,
  expectStored,
  filterByAttributes,
  loadCareer,
  loadDatabase,
  openColumns,
  openFilterPanel,
  openSection,
  phoneSort,
  PHONE,
  expectSidewaysScroll,
  pinnedWidth,
  playerCard,
  scrollLeftOf,
  test,
  WIDE,
} from "./support.ts";

test.use(WIDE);

/** The options of the phone's "Sortuj" list, as shown. */
const sortOptions = (page: Page) => phoneSort(page).locator("option");

/** The width of a box that is drawn. */
const widthOf = async (locator: Locator): Promise<number> => (await drawnBox(locator)).width;

test.describe("wide table columns", () => {
  test("lists the default columns in the design's order, with rows of 48 px and a head of 38 px", async ({
    page,
  }) => {
    await loadCareer(page);
    const panel = await openFilterPanel(page);
    await panel.getByRole("checkbox", { name: "Pokaż potencjał" }).check();
    await panel.getByRole("button", { name: "Zamknij" }).click();
    await expect(page.locator("table.players thead th")).toHaveText([
      "Zawodnik",
      "Poz.",
      "Wiek",
      "OVR",
      "Potencjał",
      "Szczyt",
      "Cena (€)",
      "Klub",
      "Kraj",
    ]);
    const head = await drawnBox(page.getByRole("columnheader", { name: /^OVR(,|$)/u }));
    expect(head.height).toBeCloseTo(38, 0);
    const row = await drawnBox(page.locator("tbody tr[aria-rowindex]").first());
    expect(row.height).toBeCloseTo(48, 0);
    // The face's slot: 44 by 39 (the synthetic game has no graphics; the probe puts a slot as it draws it).
    const face = await page.evaluate(() => {
      const slot = document.createElement("span");
      slot.className = "portrait-slot";
      document.querySelector(".players .who")?.prepend(slot);
      const box = slot.getBoundingClientRect();
      slot.remove();
      return [box.width, box.height];
    });
    expect(face).toEqual([44, 39]);
  });
});

test.describe("column picker", () => {
  test('opens the non-modal "Kolumny" panel with a checkbox per column, shared with the eyes', async ({
    page,
  }) => {
    await loadDatabase(page);
    const button = page.getByRole("button", { name: "Kolumny", exact: true });
    await expect(button).toHaveAttribute("aria-expanded", "false");
    // Before the panel: a press outside closes it.
    await openSection(page, "Klub");
    const panel = await openColumns(page);
    await expect(button).toHaveAttribute("aria-expanded", "true");
    // The columns the filters' eyes control are all in the panel.
    const labels = ["Klub", "Liga", "Wzrost (cm)", "Typ rozwoju", "Podatny na kontuzje"];
    await Promise.all(
      labels.map((label) =>
        expect(panel.getByRole("checkbox", { name: label, exact: true })).toBeVisible(),
      ),
    );
    const club = panel.getByRole("checkbox", { name: "Klub", exact: true });
    await expect(club).toBeChecked();
    await club.uncheck();
    await expect(page.getByRole("columnheader", { name: /^Klub/u })).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Pokaż kolumnę: Klub", exact: true }),
    ).toHaveAttribute("aria-pressed", "false");
    // And a column shown here opens its eye too.
    await panel.getByRole("checkbox", { name: "Liga", exact: true }).check();
    await expect(page.getByRole("columnheader", { name: /^Liga/u })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Pokaż kolumnę: Liga", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expectStored(page, "preferences", {
      value: { columns: { clubName: "hidden", leagueName: "shown" } },
    });
    // Escape closes it and keeps the keyboard on its button.
    await panel.getByRole("checkbox", { name: "Liga", exact: true }).focus();
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(button).toBeFocused();
    // A press outside closes it too.
    await openColumns(page);
    await page.locator("p.count").click();
    await expect(page.getByRole("group", { name: "Kolumny" })).toBeHidden();
  });
});

test.describe("clear filters", () => {
  test('offers "Wyczyść filtry" above the table only while a filter is set', async ({ page }) => {
    await loadDatabase(page);
    const reset = page.getByRole("button", { name: "Wyczyść filtry", exact: true });
    await expect(reset).toHaveCount(0);
    const panel = await openFilterPanel(page);
    const goalkeeper = panel.getByRole("button", { name: "Bramkarz", exact: true });
    await goalkeeper.click();
    await expectCount(page, "8 zawodników");
    await expect(reset).toBeVisible();
    await reset.click();
    await expect(goalkeeper).toHaveAttribute("aria-pressed", "false");
    await expectCount(page, "62 zawodników");
    await expect(reset).toHaveCount(0);
  });

  // Both clear buttons remove themselves when pressed: the keyboard moves to the results heading.
  test("keeps the keyboard in the results after clearing with either button", async ({ page }) => {
    await loadDatabase(page);
    const panel = await openFilterPanel(page);
    await panel.getByRole("button", { name: "Bramkarz", exact: true }).click();
    await page.keyboard.press("Escape");
    const reset = page
      .locator(".results-bar")
      .getByRole("button", { name: "Wyczyść filtry", exact: true });
    await reset.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#results-title")).toBeFocused();
    await expectCount(page, "62 zawodników");

    await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill("nie ma takiego");
    await expect(page.getByText("Żaden zawodnik nie spełnia filtrów.")).toBeVisible();
    const noMatches = page
      .locator(".results > .msg")
      .getByRole("button", { name: "Wyczyść filtry", exact: true });
    await noMatches.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#results-title")).toBeFocused();
    await expect(page.getByText("Żaden zawodnik nie spełnia filtrów.")).toHaveCount(0);
    await expectCount(page, "62 zawodników");
  });
});

test.describe("sorting heads", () => {
  test("sorts by a heading, marks its direction and names what the button sorts by", async ({
    page,
  }) => {
    await loadDatabase(page);
    const age = page.getByRole("columnheader", { name: /^Wiek/u });
    const button = age.getByRole("button");
    await expect(button).toHaveAccessibleName("Wiek");
    await expect(age.locator(".sort")).toHaveCSS("opacity", "0");
    await button.click();
    await expect(age).toHaveAttribute("aria-sort", "ascending");
    await expect(button).toHaveAccessibleName("Wiek, rosnąco");
    await expect(age.locator(".sort")).toHaveCSS("opacity", "1");
    await expect(age.locator(".sort .up")).toHaveCSS("fill", "rgb(242, 197, 29)");
    await expect(age).toHaveCSS("background-color", "rgb(10, 63, 36)");
    await button.click();
    await expect(age).toHaveAttribute("aria-sort", "descending");
    await expect(age.locator(".sort .down")).toHaveCSS("fill", "rgb(242, 197, 29)");
    // An unsorted head keeps the lighter green and faint triangles.
    const ovr = page.getByRole("columnheader", { name: /^OVR(,|$)/u });
    await expect(ovr.locator(".sort")).toHaveCSS("opacity", "0");
    await expect(ovr).toHaveCSS("background-color", "rgb(17, 90, 52)");
    // The position sorts from the goalkeeper to the striker.
    const position = page.getByRole("columnheader", { name: /^Poz\./u });
    await position.getByRole("button").click();
    await expect(position).toHaveAttribute("aria-sort", "ascending");
    await expect(page.locator("tbody tr[aria-rowindex]").first().locator(".position")).toHaveText(
      "GK",
    );
  });

  test("marks the row whose card is open with an accent bar", async ({ page }) => {
    await loadDatabase(page);
    const row = page.locator("tbody tr[aria-rowindex]").first();
    await expect(row).not.toHaveClass(/row-open/u);
    await row.locator("button.who").click();
    await expect(playerCard(page)).toBeVisible();
    await expect(row).toHaveClass(/row-open/u);
    const shadow = await row.locator("th").evaluate((cell) => getComputedStyle(cell).boxShadow);
    expect(shadow).toContain("inset");
    await page.keyboard.press("Escape");
    await expect(playerCard(page)).toBeHidden();
    await expect(row).not.toHaveClass(/row-open/u);
  });
});

test.describe("phone sort list", () => {
  test.use(PHONE);

  test('lists only the orders no column head offers, and reads "Sortuj" while a column sorts', async ({
    page,
  }) => {
    await loadDatabase(page);
    const sort = phoneSort(page);
    await expect(sortOptions(page)).toHaveText([
      "Sortuj",
      "Najmłodsi",
      "Najstarsi",
      "Od bramkarza",
      "Od napastnika",
      "Klub A–Z",
      "Klub Z–A",
    ]);
    await expect(sort).toHaveValue("");
    // From the goalkeeper: the first row is a goalkeeper, whose plate reads GK.
    await sort.selectOption({ label: "Od bramkarza" });
    await expect(sort).toHaveValue("positionCode:ascending");
    await expect(
      page.locator(".player-row").first().locator(".player-row-meta .position"),
    ).toHaveText("GK");
    // A column head sorts: the list shows "Sortuj" again.
    await page.getByRole("button", { name: /^OVR/u }).click();
    await expect(sort).toHaveValue("");
    expect(
      await sort.evaluate((select: HTMLSelectElement) => select.selectedOptions[0]?.text),
    ).toBe("Sortuj");
    // The youngest are first of the ages.
    await sort.selectOption({ label: "Najmłodsi" });
    await expect(sort).toHaveValue("age:ascending");
  });
});

test.describe("phone pinned columns", () => {
  test.use(PHONE);

  test("pins the chosen columns right after the name and drops the oldest pin that no longer fits", async ({
    page,
  }) => {
    await loadCareer(page);
    const panel = await openColumns(page);
    await expect(panel).toBeInViewport({ ratio: 1 });
    // A column not shown cannot be pinned; showing it enables its pin.
    await expect(panel.getByRole("button", { name: "Przypnij: Liga", exact: true })).toBeDisabled();
    await panel.getByRole("button", { name: "Przypnij: OVR", exact: true }).click();
    await expect(panel.getByRole("button", { name: "Odepnij: OVR", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expectStored(page, "preferences", { value: { pinnedColumns: ["overall"] } });
    await panel.getByRole("checkbox", { name: "Poz.", exact: true }).check();
    await panel.getByRole("button", { name: "Przypnij: Poz.", exact: true }).click();
    await panel.getByRole("checkbox", { name: "Liga", exact: true }).check();
    await expectStored(page, "preferences", {
      value: { pinnedColumns: ["overall", "positionCode"] },
    });
    await page.getByRole("button", { name: "Kolumny", exact: true }).click();
    // Both fit beside the name at 390 px; at 320 px they pass 80 % of the width with it, so the older
    // OVR pin is dropped.
    const pinnedHeads = page.locator(".player-rows-header .column-label.pinned");
    await expect(pinnedHeads).toHaveText(["OVR", "Poz."]);
    await page.setViewportSize({ width: 320, height: 844 });
    await expect(pinnedHeads).toHaveText(["Poz."]);
    const row = page.locator(".player-row").first();
    const pinned = row.locator(".player-row-cell.pinned");
    await expect(pinned).toHaveCount(1);
    await expect(pinned).toHaveCSS("position", "sticky");
    const name = await drawnBox(row.locator(".player-row-text"));
    const before = await drawnBox(pinned);
    const edge = name.x + name.width;
    expect(before.x).toBeCloseTo(edge, 0);
    await page.locator(".scroll").evaluate((list) => {
      list.scrollTo(120, 0);
    });
    await expect.poll(async () => (await drawnBox(pinned)).x).toBeCloseTo(edge, 0);
    // The pins come back with the stored preferences.
    await page.reload();
    await expectCount(page, "62 zawodników");
    await expect(pinnedHeads).toHaveText(["Poz."]);
  });
});

test.describe("phone pinned head focus", () => {
  test.use(PHONE);

  test("keeps a head focused after a pin clear of the pin", async ({ page }) => {
    await loadCareer(page);
    const panel = await openColumns(page);
    await panel.getByRole("button", { name: "Przypnij: OVR", exact: true }).click();
    for (const name of ["Poz.", "Klub", "Liga", "Wiek"]) {
      // oxlint-disable-next-line no-await-in-loop -- one click after another
      await chooseColumn(page, name);
    }
    await page.getByRole("button", { name: "Kolumny", exact: true }).click();
    const header = page.locator(".player-rows-header");
    const pin = header.locator(".column-label.pinned");
    const next = header.locator(".column-label:not(.pinned)").first();
    await expect(pin).toHaveText("OVR");
    await expect(next).toHaveText("Poz.");
    await pin.focus();
    const list = page.locator(".scroll");
    await list.evaluate((element) => {
      element.scrollTo(200, 0);
    });
    await expect.poll(async () => list.evaluate(scrollLeftOf)).toBeGreaterThan(0);
    const scrolled = await list.evaluate(scrollLeftOf);
    await expect.poll(async () => header.evaluate(scrollLeftOf)).toBe(scrolled);
    await page.keyboard.press("Tab");
    await expect(next).toBeFocused();
    await expect
      .poll(async () => {
        const [headBox, pinBox] = await Promise.all([next.boundingBox(), pin.boundingBox()]);
        if (headBox === null || pinBox === null) return Number.NEGATIVE_INFINITY;
        return headBox.x - (pinBox.x + pinBox.width);
      })
      .toBeGreaterThanOrEqual(-1);
  });
});

test.describe("phone table layout", () => {
  test.use(PHONE);

  test("draws rows of 58 px and narrows the pinned column to 60 % on a 320 px screen", async ({
    page,
  }) => {
    await loadDatabase(page);
    // With few columns the name takes the free room.
    const row = page.locator(".player-row").first();
    const rating = row.locator(".player-row-cell").first();
    await expect.poll(async () => 390 - (await drawnBox(rating)).x).toBeLessThan(80);
    await filterByAttributes(page, "Przyspieszenie", "Szybkość", "Drybling");
    await expectSidewaysScroll(page);
    expect((await drawnBox(row)).height).toBeCloseTo(58, 0);
    const name = row.locator(".player-row-text");
    expect(await widthOf(name)).toBeCloseTo(await pinnedWidth(page), 0);
    // The face's slot in the pinned column: 35 by 31.
    const face = await row.locator(".player-row-text").evaluate((cell) => {
      const slot = document.createElement("span");
      slot.className = "portrait-slot";
      cell.prepend(slot);
      const box = slot.getBoundingClientRect();
      slot.remove();
      return [box.width, box.height];
    });
    expect(face).toEqual([35, 31]);
    await page.setViewportSize({ width: 320, height: 844 });
    await expect
      .poll(async () => Math.abs((await widthOf(name)) - (await pinnedWidth(page))))
      .toBeLessThan(1);
  });
});
