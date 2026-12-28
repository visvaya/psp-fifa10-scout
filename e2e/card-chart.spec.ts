import type { Locator } from "@playwright/test";
import {
  expandSections,
  expect,
  expectNoAxeViolations,
  loadCareer,
  loadDatabase,
  openCardEnlarged,
  playerCard,
  PHONE,
  showPotential,
  test,
} from "./support.ts";

/**
 * The level's "?" on its turned title's line, its glyph just past the title's top end: the word after it.
 * The title's place comes from the svg's matrix: WebKit misplaces a turned text's bounding box.
 */
const expectHelpPastTitle = async (chart: Locator) => {
  const { titleX, titleTop, glyphX, glyphBottom } = await chart
    .locator(".chart-plot")
    .evaluate((plot) => {
      const title = plot.querySelector<SVGTextElement>("text[transform]");
      const matrix = title?.ownerSVGElement?.getScreenCTM();
      const help = plot.querySelector(".level-help .field-help");
      if (title === null || matrix === null || matrix === undefined || help === null)
        throw new Error("The chart has no level title with its help");
      const glyph = document.createRange();
      glyph.selectNodeContents(help);
      const box = glyph.getBoundingClientRect();
      const [x, y] = [title.x.baseVal.getItem(0).value, title.y.baseVal.getItem(0).value];
      return {
        titleX: x * matrix.a + matrix.e,
        titleTop: (y - title.getComputedTextLength() / 2) * matrix.a + matrix.f,
        glyphX: box.left + box.width / 2,
        glyphBottom: box.bottom,
      };
    });
  expect(Math.abs(titleX - glyphX)).toBeLessThan(3);
  expect(glyphBottom).toBeLessThanOrEqual(titleTop);
  expect(glyphBottom).toBeGreaterThan(titleTop - 16);
};

test.describe("development curves", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  // A small chart of the skill curve beside each style in the filters, and the chart on the card
  // between the actions and the folded sections, explained behind its "?".
  test("draws the curve beside each style and on the card", async ({ page }) => {
    await loadDatabase(page);
    await page.getByRole("checkbox", { name: "Pokaż potencjał" }).check();
    await expandSections(page);
    const styles = page.getByRole("group", { name: "Styl rozwoju", exact: true });
    await expect(styles.locator("label.check svg.sparkline").first()).toBeVisible();
    await expect(styles.locator("label.check:not(:has(svg.sparkline))")).toHaveCount(0);
    await page.locator("[data-player-id]").first().click();
    // The synthetic database has one flat curve, the game's fallback, so every curve peaks at 15.
    const card = playerCard(page);
    const chart = card.locator(".card-chart");
    await expect(chart).toBeVisible();
    // A flat line's box has no height, so it does not count as visible: its drawn path is read instead.
    await expect(chart.locator(".chart-past")).toHaveAttribute("d", /^M.+L/u);
    await expect(chart.locator(".chart-next")).toHaveAttribute("d", /^M.+L/u);
    await expect(chart.locator(".chart-label")).toHaveCount(2);
    const [actions, chartBox, sections] = await Promise.all([
      card.locator(".card-actions").boundingBox(),
      chart.boundingBox(),
      card.locator(".card-sections").boundingBox(),
    ]);
    expect(chartBox?.y ?? 0).toBeGreaterThan((actions?.y ?? 0) + (actions?.height ?? 0));
    expect((chartBox?.y ?? 0) + (chartBox?.height ?? 0)).toBeLessThanOrEqual(sections?.y ?? 0);
    await expect(chart.getByRole("button", { name: /^Powiększ wykres: / })).toBeVisible();
    await chart.getByRole("button", { name: "Wyjaśnienie: Krzywa rozwoju" }).click();
    await expect(
      chart.getByText(/^Krzywa\sz\sdanych gry.*Szczyt\sw\swieku\s15\slat\.$/u),
    ).toBeVisible();
    await expectNoAxeViolations(page);
  });
});

test.describe("development chart", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  // The small chart opens a large one, narrower than the card: ages and levels on labelled axes, the
  // level explained behind a "?", no labels on the chart, each mark named once in the legend under it,
  // and the data in a table for screen readers.
  test("opens the large chart from the card and returns to it", async ({ page }) => {
    await loadDatabase(page);
    await page.getByRole("checkbox", { name: "Pokaż potencjał" }).check();
    await page.getByRole("searchbox", { name: "Nazwisko" }).fill("brozek");
    await page.getByRole("button", { name: "Paweł Brożek" }).click();
    const card = playerCard(page, "Paweł Brożek");
    const age = await card.locator(".card-age").innerText();
    const open = card.getByRole("button", { name: "Powiększ wykres: Paweł Brożek" });
    // Flat: the peak spans every age, so he is within it, on the card and on the chart.
    await expect(card.locator(".card-chart .quiet")).toHaveText(/^w\sszczycie$/u);
    await open.click();
    const chart = page.getByRole("dialog", { name: "Krzywa rozwoju: Paweł Brożek" });
    await expect(chart.locator("svg text").getByText("Wiek", { exact: true })).toBeVisible();
    const level = "Poziom umiejętności";
    await expect(chart.locator("svg text").getByText(level, { exact: true })).toBeVisible();
    await expect(chart.locator("svg text").getByText(/szczyt|sezonie/u)).toHaveCount(0);
    const legend = chart.locator(".chart-legend li");
    // The synthetic curve is flat: it peaks at 15, and every age is within the peak.
    await expect(legend).toHaveText([
      new RegExp(`^wiek w\\stym sezonie: ${age}, w\\sszczycie$`, "u"),
      /^okres szczytu: 15–45\slat/u,
      /^szczyt: 15\slat, poziom \d+$/u,
      // Every sample player retires at 35, inside the chart's ages (roadmap 118).
      RETIREMENT_LEGEND,
    ]);
    await expect(chart.getByRole("table").getByRole("row")).toHaveCount(32);
    const [chartBox, cardBox] = await Promise.all([chart.boundingBox(), card.boundingBox()]);
    expect(chartBox?.width ?? 0).toBeLessThan(cardBox?.width ?? 0);
    await expectNoAxeViolations(page);
    const explanation = chart.getByText(/^Gra\sliczy umiejętności techniczne/u);
    await chart.getByRole("button", { name: `Wyjaśnienie: ${level}` }).click();
    await expect(explanation).toBeVisible();
    // Escape closes the explanation first, then the chart.
    await page.keyboard.press("Escape");
    await expect(explanation).toBeHidden();
    await expect(chart).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(chart).toHaveCount(0);
    await expect(card).toBeVisible();
    await expect(open).toBeFocused();
  });

  // Owner, 2026-11-07: with a career the axis is his OVR, projected from this season's age to 45.
  test("draws his projected OVR with a career", async ({ page }) => {
    await loadCareer(page);
    await page.getByRole("checkbox", { name: "Pokaż potencjał" }).check();
    await page.getByRole("button", { name: /^Lionel Messi/u }).click();
    const card = playerCard(page, "Lionel Messi");
    await card.getByRole("button", { name: "Powiększ wykres: Lionel Messi" }).click();
    const chart = page.getByRole("dialog", { name: "Krzywa rozwoju: Lionel Messi" });
    // The level's title turned along the axis (owner, 2026-11-11), its "?" just past its top end.
    const title = chart.locator("svg text").getByText("OVR", { exact: true });
    await expect(title).toBeVisible();
    await expectHelpPastTitle(chart);
    const legend = chart.locator(".chart-legend li");
    await expect(legend.first()).toHaveText(/, OVR \d+$/u);
    await expect(legend.nth(2)).toHaveText(/^szczyt: \d+\s\S+, OVR \d+$/u);
    await expect(legend.last()).toHaveText(RETIREMENT_LEGEND);
    // His career ends inside the chart: a line after his last season, the ages past it faded.
    await expect(chart.locator(".chart-plot .retirement")).toHaveCount(1);
    await expect(chart.locator(".chart-plot .past-career")).toHaveCount(1);
    await expect(chart.getByRole("columnheader", { name: "OVR" })).toBeAttached();
    await expectNoAxeViolations(page);
  });
});

/**
 * For each legend item, whether its words start on its mark's line: their first line's top above the
 * mark's bottom edge. Runs in the page.
 */
const wordsBesideMarks = (items: Element[]): boolean[] =>
  items.map((item) => {
    const mark = item.querySelector(".legend-mark");
    if (mark === null) return false;
    const words = document.createRange();
    words.selectNodeContents(item);
    words.setStartAfter(mark);
    const first = words.getClientRects()[0];
    const box = mark.getBoundingClientRect();
    return first !== undefined && first.top < box.bottom && first.bottom > box.top;
  });

/** How many of the legend's "?" end past its right edge. */
const helpsPastRightEdge = (legend: Element): number => {
  const edge = legend.getBoundingClientRect().right;
  return [...legend.querySelectorAll("button")].filter(
    (help) => help.getBoundingClientRect().right > edge,
  ).length;
};

test.describe("development chart on a phone", () => {
  test.use(PHONE);

  test("fits the chart's dialog without a horizontal scroll", async ({ page }) => {
    await loadDatabase(page);
    await showPotential(page);
    await page.locator("[data-player-id]").first().click();
    await page.getByRole("button", { name: /^Powiększ wykres: /u }).click();
    const chart = page.getByRole("dialog", { name: /^Krzywa rozwoju: /u });
    await expect(chart.locator(".chart-plot > svg")).toBeVisible();
    const [overflow, svgWidth, bodyWidth] = await chart
      .locator(".dialog-body")
      .evaluate((body) => [
        body.scrollWidth - body.clientWidth,
        body.querySelector(".chart-plot > svg")?.getBoundingClientRect().width ?? 0,
        body.clientWidth,
      ]);
    expect(overflow).toBe(0);
    expect(svgWidth).toBeLessThanOrEqual(bodyWidth);
    await expectNoAxeViolations(page);
  });

  // The owner, 2026-11-11 (iPhone): the dialog scrolled far past the legend. The data table for screen
  // readers must not stretch it, and each legend mark stands beside its words, not above them.
  test("ends the dialog's scroll at the legend, each mark beside its words", async ({ page }) => {
    await loadCareer(page);
    await showPotential(page);
    await page.getByRole("button", { name: /^Lionel Messi/u }).click();
    await page.getByRole("button", { name: /^Powiększ wykres: /u }).click();
    const chart = page.getByRole("dialog", { name: /^Krzywa rozwoju: /u });
    await expect(chart.locator(".chart-plot > svg")).toBeVisible();
    // A table ignores the 1px height of .visually-hidden and keeps its rows' height (705px here),
    // which iOS Safari counts in the dialog's scroll and these engines do not.
    const hidden = await chart.locator(".curve-chart .visually-hidden").boundingBox();
    const lines = await chart.locator(".chart-legend li").evaluateAll(wordsBesideMarks);
    expect(hidden?.height).toBeLessThanOrEqual(1);
    expect(lines).toEqual([true, true, true, true]);
  });

  // With enlarged text the legend's words wrap over several lines: each mark stays level with their
  // first line, and the "?" of the plateau and of his career's end stay inside the legend's width.
  test("keeps the legend within its width with enlarged text", async ({ page }) => {
    await openCardEnlarged(page);
    await page.getByRole("button", { name: /^Powiększ wykres: /u }).click();
    const chart = page.getByRole("dialog", { name: /^Krzywa rozwoju: /u });
    const legend = chart.locator(".chart-legend");
    const helps = legend.getByRole("button");
    await expect(helps).toHaveCount(2);
    const [overflow, helpsPast] = await Promise.all([
      legend.evaluate((element) => element.scrollWidth - element.clientWidth),
      legend.evaluate(helpsPastRightEdge),
    ]);
    const lines = await legend.locator("li").evaluateAll(wordsBesideMarks);
    expect(overflow).toBe(0);
    expect(helpsPast).toBe(0);
    expect(lines).toEqual([true, true, true, true]);
  });
});

/** The last season's age, shortly (roadmap 127); the two ages are explained behind its "?". */
const RETIREMENT_LEGEND = /^ostatni sezon: \d+\s\S+/u;
