// A field's explanation behind its "?" button (owner, 2026-11-06): opened by keyboard or tap, closed by
// Escape or a tap outside, one at a time, on screen at phone width, in the filters and on the card.
import type { Locator, Page } from "@playwright/test";
import {
  expect,
  expectNoAxeViolations,
  expandSections,
  expectNoHorizontalOverflow,
  loadCareer,
  openAllCardSections,
  openFilterPanel,
  openFilters,
  openView,
  PHONE,
  playerCard,
  showPotential,
  test,
  openSection,
} from "./support.ts";

/** The panel a "?" button opens. */
const panelOf = async (page: Page, button: Locator): Promise<Locator> => {
  const id = await button.getAttribute("aria-controls");
  expect(id).not.toBeNull();
  return page.locator(`[id="${String(id)}"]`);
};

/** The panel lies within the viewport's width. */
/** The right edges of elements on the screen. */
const rightEdges = (elements: Element[]): number[] =>
  elements.map((element) => element.getBoundingClientRect().right);

/** The card's "?" nearest its right edge, whichever field the card's layout puts there. */
const rightmostHelp = async (card: Locator): Promise<Locator> => {
  const buttons = card.locator(".facts").getByRole("button", { name: /^Wyjaśnienie: /u });
  const edges = await buttons.evaluateAll(rightEdges);
  return buttons.nth(edges.indexOf(Math.max(...edges)));
};

const expectOnScreen = async (page: Page, panel: Locator) => {
  const box = await panel.boundingBox();
  const width = page.viewportSize()?.width ?? 0;
  expect(box).not.toBeNull();
  expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? Number.POSITIVE_INFINITY)).toBeLessThanOrEqual(width);
};

/** Where a summary's name ends on screen, without its marker. */
const nameEnd = async (summary: Locator) =>
  summary.locator("> span").evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return range.getBoundingClientRect().right;
  });

/**
 * The "Cechy" section's "?" lies on its summary's line, right after the name; it opens its panel without
 * toggling the section, and the summary still does.
 */
const expectSectionHelpOnSummary = async (page: Page, scope: Locator) => {
  const summary = scope.locator("summary").filter({ hasText: /^Cechy$/u });
  const button = scope.getByRole("button", { name: "Wyjaśnienie: Cechy" });
  await summary.scrollIntoViewIfNeeded();
  const [row, mark] = await Promise.all([summary.boundingBox(), button.boundingBox()]);
  const middle = (mark?.y ?? -1) + (mark?.height ?? 0) / 2;
  expect(middle).toBeGreaterThan(row?.y ?? Number.POSITIVE_INFINITY);
  expect(middle).toBeLessThan((row?.y ?? 0) + (row?.height ?? 0));
  // The touch target reaches past the mark it centres, so its middle is measured: just after the name.
  const end = await nameEnd(summary);
  const centre = (mark?.x ?? -1) + (mark?.width ?? 0) / 2;
  expect(centre).toBeGreaterThan(end);
  expect(centre).toBeLessThan(end + 32);
  const section = summary.locator("..");
  await button.click();
  const panel = await panelOf(page, button);
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("Cechy pochodzą z bazy gry");
  // A tap on the explanation itself lands on it (so it can scroll) and leaves it open.
  await panel.click({ timeout: 3000 });
  await expect(panel).toBeVisible();
  await expect(section).not.toHaveAttribute("open");
  await page.keyboard.press("Escape");
  await expect(button).toBeFocused();
  await summary.click();
  await expect(section).toHaveAttribute("open");
};

/**
 * Each shown "?" whose middle lies more than 2 px from the middle of the first line of the text it
 * follows (its field's name), and of its last where the "?" runs on after the text, with the nearer
 * distance; runs in the page (owner, 2026-11-14: a switch's "?" sat lower than its name).
 */
const helpsOffTheirLine = (buttons: Element[]): string[] =>
  buttons.flatMap((button) => {
    const box = button.getBoundingClientRect();
    const walker = document.createTreeWalker(button.parentElement ?? button, NodeFilter.SHOW_TEXT);
    let name: Node | null = walker.nextNode();
    while (
      name !== null &&
      (name.textContent?.trim() === "" ||
        !(name.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING))
    )
      name = walker.nextNode();
    if (box.width === 0 || name === null) return [];
    const range = document.createRange();
    range.selectNodeContents(name);
    const lines = [...range.getClientRects()];
    const offset = Math.min(
      ...[lines[0], lines.at(-1)].map((line) =>
        Math.abs((box.top + box.bottom - (line?.top ?? 0) - (line?.bottom ?? 0)) / 2),
      ),
    );
    return offset > 2
      ? [`${String(button.getAttribute("aria-label"))}: ${offset.toFixed(1)} px`]
      : [];
  });

/** Every shown field's "?" in the scope sits on its name's line. */
const expectHelpsOnTheirLines = async (scope: Locator) => {
  expect(
    await scope.locator(".field-help:not(.field-warning)").evaluateAll(helpsOffTheirLine),
  ).toEqual([]);
};

/** In the filters with the panel's switches (a career, the potential shown) and on the card. */
const expectWideHelpsOnTheirLines = async (page: Page) => {
  await loadCareer(page);
  const panel = await openFilterPanel(page);
  await panel.getByRole("checkbox", { name: "Pokaż potencjał" }).check();
  await expandSections(page);
  await expectHelpsOnTheirLines(page.locator(".filter-form"));
  await page.getByRole("button", { name: /^Lionel Messi/u }).click();
  const card = playerCard(page, "Lionel Messi");
  await openAllCardSections(card);
  await expectHelpsOnTheirLines(card);
};

test.describe("field explanations, wide", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  // Owner, 2026-11-11: what to pick and where it is stays in sight; details and exceptions go behind
  // each card's "?".
  test("keeps the files view's details behind each card's ?", async ({ page }) => {
    await loadCareer(page);
    await openView(page, "Pliki");
    await expect(page.getByText(/^Zapis kariery jest zwykle w\sfolderze/u)).toBeVisible();
    await expect(page.getByText(/^Pliki leżą w\sobrazie ISO/u)).toBeVisible();
    const save = page.getByRole("button", { name: "Wyjaśnienie: Zapis kariery" });
    const folders = await panelOf(page, save);
    await expect(folders).toBeHidden();
    await save.click();
    await expect(folders).toHaveText(/^DATA\.BIN kariery ma około/u);
    await expect(folders).toBeVisible();
    const language = page.getByRole("button", { name: /^Wyjaśnienie: Nazwy klubów/u });
    await expect(await panelOf(page, language)).toHaveText(/^Obraz ISO zawiera nazwy/u);
    await expectNoAxeViolations(page);
  });

  test("open by keyboard, close by Escape back on the button, one at a time", async ({ page }) => {
    await loadCareer(page);
    await openFilterPanel(page);
    const button = page.getByRole("button", { name: "Wyjaśnienie: Pozycje", exact: true });
    await expect(button).toHaveAttribute("aria-expanded", "false");
    const panel = await panelOf(page, button);
    await expect(panel).toBeHidden();
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(panel).toBeVisible();
    await expect(panel).toContainText("te same wagi atrybutów");
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expectOnScreen(page, panel);
    await expectNoAxeViolations(page);
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(button).toBeFocused();

    // Opening another closes the first; a click outside closes the second.
    await button.click();
    await expect(panel).toBeVisible();
    const weakFoot = page.getByRole("button", { name: "Wyjaśnienie: Słabsza noga (1–5)" });
    await weakFoot.click();
    await expect(panel).toBeHidden();
    const weakFootPanel = await panelOf(page, weakFoot);
    await expect(weakFootPanel).toBeVisible();
    await page.locator("p.count").click();
    await expect(weakFootPanel).toBeHidden();
  });

  test("puts a section's explanation on its summary's line", async ({ page }) => {
    await loadCareer(page);
    await openFilterPanel(page);
    await expectSectionHelpOnSummary(page, page.locator("body"));
  });
});

test.describe("field explanations, wide: the match rating", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("names KR the game's way and explains it as a rolling rating", async ({ page }) => {
    await loadCareer(page);
    await openSection(page, "Sezon");
    await expect(page.getByRole("group", { name: "KR (forma)", exact: true })).toBeVisible();
    const button = page.getByRole("button", { name: "Wyjaśnienie: KR (forma)" });
    await button.click();
    const panel = await panelOf(page, button);
    await expect(panel).toContainText("ocena krocząca ze wszystkich meczów");
    await expect(panel).toContainText("Na początku sezonu gra jej nie zeruje");
  });
});

test.describe("field explanations on the wide card", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("puts each field's ? on its name's line, in the filters and on the card", ({ page }) =>
    expectWideHelpsOnTheirLines(page));

  // The panel is placed against the screen, so it can reach past the card; a click there is not a click
  // on the backdrop and keeps the card open.
  test("keeps the card open on a click in the panel beyond its edge", async ({ page }) => {
    await loadCareer(page);
    await page.getByRole("button", { name: "Lionel Messi" }).click();
    const card = playerCard(page, "Lionel Messi");
    const button = await rightmostHelp(card);
    await button.click();
    const panel = await panelOf(page, button);
    await expect(panel).toBeVisible();
    const panelBox = await panel.boundingBox();
    expect(panelBox?.x ?? -1).toBeGreaterThanOrEqual(0);
    expect((panelBox?.x ?? 0) + (panelBox?.width ?? 0)).toBeLessThanOrEqual(1280);
    // The panel sits over the card's right side; its own click never closes the card.
    await panel.click();
    await expect(card).toBeVisible();
    await expect(panel).toBeVisible();
    // The season section: one "?" beside its summary; none on the stat rows.
    await expect(card.locator("summary").filter({ hasText: "Ten sezon" })).toBeVisible();
    await expect(card.getByRole("button", { name: "Wyjaśnienie: Ten sezon" })).toBeVisible();
    await expect(card.getByRole("button", { name: "Wyjaśnienie: Występy w lidze" })).toHaveCount(0);
  });

  test("closes a panel whose button scrolls out of sight", async ({ page }) => {
    await loadCareer(page);
    await page.getByRole("button", { name: "Lionel Messi" }).click();
    const card = playerCard(page, "Lionel Messi");
    const button = card.getByRole("button", { name: "Wyjaśnienie: Wiek", exact: true });
    await button.click();
    const panel = await panelOf(page, button);
    await expect(panel).toBeVisible();
    await card.locator(".card-scroll").evaluate((element) => {
      element.scrollTo(0, element.scrollHeight);
    });
    await expect(panel).toBeHidden();
    await expect(card).toBeVisible();
  });
});

// A describe's opening, alike in every spec to the literal-blind duplicate check. jscpd:ignore-start
test.describe("field explanations, phone", () => {
  test.use(PHONE);
  // jscpd:ignore-end

  test("open by tap in the filter panel, close by a tap outside and by Escape", async ({
    page,
  }) => {
    await loadCareer(page);
    const dialog = await openFilters(page);
    const button = dialog.getByRole("button", { name: "Wyjaśnienie: Pozycje", exact: true });
    const panel = await panelOf(page, button);
    await button.tap();
    await expect(panel).toBeVisible();
    await expectOnScreen(page, panel);
    await expectNoHorizontalOverflow(page);
    await expectNoAxeViolations(page);
    await dialog.getByRole("heading", { name: "Filtry" }).tap();
    await expect(panel).toBeHidden();
    await expect(dialog).toBeVisible();

    // Escape closes the panel only, not the dialog under it.
    await button.tap();
    await expect(panel).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(dialog).toBeVisible();
    await expect(button).toBeFocused();
  });

  test("puts each field's ? on its name's line in the filter dialog", async ({ page }) => {
    await loadCareer(page);
    await showPotential(page);
    const dialog = await openFilters(page);
    await expandSections(page);
    await expectHelpsOnTheirLines(dialog);
  });

  test("puts a section's explanation on its summary's line in the filter dialog", async ({
    page,
  }) => {
    await loadCareer(page);
    await expectSectionHelpOnSummary(page, await openFilters(page));
    await expectNoHorizontalOverflow(page);
  });

  test("explains a row of the player card", async ({ page }) => {
    await loadCareer(page);
    await page
      .getByRole("button", { name: /^Lionel Messi/u })
      .first()
      .tap();
    const card = playerCard(page, "Lionel Messi");
    const button = card.getByRole("button", { name: "Wyjaśnienie: Cena" });
    const panel = await panelOf(page, button);
    await button.tap();
    await expect(panel).toContainText("jak CENA na liście rynku transferowego");
    await expectOnScreen(page, panel);
    await expectNoAxeViolations(page);
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(card).toBeVisible();
  });
});

/** An element scrolled to the end of its content, to the pixel. */
const scrolledToEnd = (element: Element): boolean =>
  element.scrollTop + element.clientHeight >= element.scrollHeight - 1;

// A describe's opening, alike in every spec to the literal-blind duplicate check. jscpd:ignore-start
test.describe("field explanations, short phone screen", () => {
  test.use({ ...PHONE, viewport: { width: 390, height: 320 } });
  // jscpd:ignore-end

  // Room on neither side of the button: the panel takes the larger side, stays on screen, keeps clear
  // of the button, and its text scrolls inside it.
  test("keeps a long explanation on screen and scrolls it", async ({ page }) => {
    await loadCareer(page);
    const dialog = await openFilters(page);
    await openSection(dialog, "Transfer");
    const button = dialog.getByRole("button", { name: "Wyjaśnienie: Klub może go sprzedać" });
    await button.evaluate((element) => {
      element.scrollIntoView({ block: "center" });
    });
    await button.tap();
    const panel = await panelOf(page, button);
    await expect(panel).toBeVisible();
    const [panelBox, buttonBox] = await Promise.all([panel.boundingBox(), button.boundingBox()]);
    const top = panelBox?.y ?? -1;
    const bottom = top + (panelBox?.height ?? Number.POSITIVE_INFINITY);
    expect(top).toBeGreaterThanOrEqual(0);
    expect(bottom).toBeLessThanOrEqual(320);
    const buttonTop = buttonBox?.y ?? 0;
    const buttonBottom = buttonTop + (buttonBox?.height ?? 0);
    expect(bottom <= buttonTop || top >= buttonBottom).toBe(true);
    const scrolled = await panel.evaluate((element) => {
      element.scrollTo(0, element.scrollHeight);
      return element.scrollHeight > element.clientHeight && element.scrollTop > 0;
    });
    expect(scrolled).toBe(true);
    // A panel that scrolls takes the focus too, or its hidden end is out of a keyboard's reach. Focused
    // directly: WebKit's Tab skips what is not a form control by default.
    await panel.evaluate((element) => {
      element.scrollTo(0, 0);
    });
    await panel.focus();
    await expect(panel).toBeFocused();
    // Focused, the panel scrolls by the keyboard to its end.
    await page.keyboard.press("End");
    await expect.poll(() => panel.evaluate(scrolledToEnd)).toBe(true);
    await expectNoAxeViolations(page);
    await expectOnScreen(page, panel);
  });
});
