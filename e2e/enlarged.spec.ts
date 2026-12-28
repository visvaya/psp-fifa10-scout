// Enlarged text on a narrow phone and a landscape one: one row of the green bar, the views scroll where the
// height is short, the list and the tabs stay reachable, nothing overflows sideways, and the main actions
// of the card, the filter panel and the files view can be reached.
import type { Locator, Page } from "@playwright/test";
import {
  enlargeText,
  expect,
  loadCareer,
  openFilters,
  openView,
  playerCard,
  sequentially,
  test,
  viewButton,
} from "./support.ts";

const SIZES = [
  { width: 360, height: 844, name: "360 by 844" },
  { width: 844, height: 390, name: "844 by 390" },
] as const;

const VIEWS = ["Zawodnicy", "Notatki", "Lista życzeń", "Mój klub", "Pliki"] as const;

const sidewaysOf = (page: Page) =>
  page.evaluate(() => {
    const main = document.querySelector<HTMLElement>("main");
    const view = document.querySelector<HTMLElement>("main .view, main .start");
    const panel = document.querySelector<HTMLElement>(".filter-panel");
    const panelBody = document.querySelector<HTMLElement>(".filter-panel-body");
    const card = document.querySelector<HTMLElement>(".card-scroll");
    const sheet = document.querySelector<HTMLElement>(".card-sheet");
    return {
      page: (document.scrollingElement?.scrollWidth ?? 0) - window.innerWidth,
      main: main === null ? 0 : main.scrollWidth - main.clientWidth,
      view: view === null ? 0 : view.scrollWidth - view.clientWidth,
      panel: Math.max(
        panel === null ? 0 : panel.scrollWidth - panel.clientWidth,
        panelBody === null ? 0 : panelBody.scrollWidth - panelBody.clientWidth,
      ),
      card: Math.max(
        card === null ? 0 : card.scrollWidth - card.clientWidth,
        sheet === null ? 0 : sheet.scrollWidth - sheet.clientWidth,
      ),
    };
  });

const expectNoSideways = async (page: Page) => {
  expect(await sidewaysOf(page)).toEqual({ page: 0, main: 0, view: 0, panel: 0, card: 0 });
};

/** The green bar's brand and update check stand on one row, not one under the other. */
const expectBarOneRow = async (page: Page) => {
  const bar = page.locator(".topbar");
  await expect(bar).toBeVisible();
  const [barBox, brandBox] = await Promise.all([
    bar.boundingBox(),
    bar.locator(".brand").boundingBox(),
  ]);
  expect(barBox?.height ?? 999).toBeLessThanOrEqual(130);
  const check = bar.locator("#update-check");
  if ((await check.count()) > 0) {
    const checkBox = await check.boundingBox();
    expect(checkBox?.y ?? 999).toBeLessThan((brandBox?.y ?? 0) + (brandBox?.height ?? 0));
  }
};

/** Brings the list into sight: the main area scrolls at 360 by 844 and the page at 844 by 390. */
const scrollListIntoView = async (page: Page) => {
  await page.evaluate(() => {
    const main = document.querySelector<HTMLElement>("main");
    if (main !== null && main.scrollHeight > main.clientHeight) main.scrollTop = main.scrollHeight;
    const pageElement = document.scrollingElement;
    if (pageElement !== null && pageElement.scrollHeight > window.innerHeight)
      pageElement.scrollTop = pageElement.scrollHeight;
  });
};

/** How many rows lie whole inside both the scrolling list and the screen. */
const wholeRowsInView = (page: Page): Promise<number> =>
  page.evaluate(() => {
    const list = document.querySelector(".scroll")?.getBoundingClientRect();
    if (list === undefined) return 0;
    const top = Math.max(list.top, 0);
    const bottom = Math.min(list.bottom, window.innerHeight);
    return [...document.querySelectorAll(".player-row")].filter((row) => {
      const box = row.getBoundingClientRect();
      return box.top >= top - 1 && box.bottom <= bottom + 1;
    }).length;
  });

/** Every tab button can be brought into sight and is inside the screen. */
const expectTabsReachable = async (page: Page) => {
  const tabs = page.getByRole("navigation", { name: "Główna" });
  await expect(tabs).toBeVisible();
  await sequentially(VIEWS, async (label) => {
    const button = viewButton(page, label);
    await button.scrollIntoViewIfNeeded();
    await expect(button).toBeInViewport();
  });
};

/** One view: the bar, no sideways scroll, the tabs and the features this view owns. */
const checkView = async (page: Page, view: string) => {
  await openView(page, view);
  await expectBarOneRow(page);
  await expectNoSideways(page);
  await expectTabsReachable(page);
  if (view === "Zawodnicy") {
    await scrollListIntoView(page);
    expect(await wholeRowsInView(page)).toBeGreaterThanOrEqual(2);
  }
  if (view === "Pliki") {
    await expectActionReachable(page, page.getByRole("button", { name: /^Pokaż zawodników/u }));
  }
};

/** Brings a main action into sight within its own scroller and checks it is inside the screen. */
const expectActionReachable = async (page: Page, action: Locator) => {
  await expect(action).toBeVisible();
  await action.scrollIntoViewIfNeeded();
  await expect(action).toBeInViewport();
};

for (const size of SIZES) {
  test.describe(`enlarged text at ${size.name}`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, hasTouch: true });

    test("keeps the bar on one row, the views within the screen and their actions and tabs in reach", async ({
      page,
    }) => {
      await page.addInitScript(enlargeText);
      await loadCareer(page);

      await sequentially(VIEWS, (view) => checkView(page, view));

      // The open card: its main action is within reach and nothing spills sideways.
      await openView(page, "Zawodnicy");
      await page.locator(".player-row").first().click();
      const card = playerCard(page);
      await expect(card).toBeVisible();
      await expectNoSideways(page);
      await expectActionReachable(page, card.getByRole("button", { name: "Dodaj do listy" }));
      await expectTabsReachable(page);
      await card.getByRole("button", { name: "Zawodnicy" }).click();
      await expect(card).toHaveCount(0);

      // The open filter panel: its main action keeps the count and the dock in reach.
      const dialog = await openFilters(page);
      await expectNoSideways(page);
      await expectActionReachable(
        page,
        dialog.getByRole("button", { name: "Pokaż 62 zawodników" }),
      );
      await expectTabsReachable(page);
    });
  });
}
