// The navigation and the views it opens: the list keeps its sort and scroll place across a visit to
// another view, and at 320 px every view fits without a sideways page scroll and passes axe.
import type { Page } from "@playwright/test";
import {
  expect,
  expectNoAxeViolations,
  loadCareer,
  loadDatabase,
  openView,
  phoneSort,
  PHONE,
  test,
  viewButton,
  viewRegion,
} from "./support.ts";

/** The player id of the first row visible below the scroll area's header. */
const firstVisiblePlayer = (page: Page) =>
  page.locator(".scroll").evaluate((scroll) => {
    const top = scroll.getBoundingClientRect().top;
    const header = scroll.querySelector("thead")?.getBoundingClientRect().bottom ?? top;
    const edge = Math.max(top, header);
    const rows = [
      ...scroll.querySelectorAll("tbody tr[aria-rowindex], .player-rows > li[aria-posinset]"),
    ];
    const row = rows.find((candidate) => candidate.getBoundingClientRect().bottom > edge + 1);
    return row?.querySelector("[data-player-id]")?.getAttribute("data-player-id") ?? null;
  });

const isWide = (page: Page) => (page.viewportSize()?.width ?? 0) >= 960;

const ageHead = (page: Page) => page.getByRole("columnheader", { name: /^Wiek/u });

const expectYoungestFirst = async (page: Page) => {
  if (isWide(page)) await expect(ageHead(page)).toHaveAttribute("aria-sort", "ascending");
  else await expect(phoneSort(page)).toHaveValue("age:ascending");
};

/** The column's head on a wide screen, the "Sortuj" list on a phone. */
const sortYoungestFirst = async (page: Page) => {
  if (isWide(page)) await ageHead(page).getByRole("button").click();
  else await phoneSort(page).selectOption({ label: "Najmłodsi" });
  await expectYoungestFirst(page);
};

/** Sorts by the youngest, scrolls down, visits the notes and returns: sort, offset and first row stay. */
const keepsListPlace = async (page: Page) => {
  await loadDatabase(page);
  await sortYoungestFirst(page);
  const scroll = page.locator(".scroll");
  const first = await firstVisiblePlayer(page);
  await scroll.evaluate((element) => {
    element.scrollTo(0, 700);
  });
  await expect.poll(async () => firstVisiblePlayer(page)).not.toBe(first);
  const before = await firstVisiblePlayer(page);
  expect(before).not.toBeNull();
  const offset = await scroll.evaluate((element) => element.scrollTop);
  expect(offset).toBeGreaterThan(0);

  await openView(page, "Notatki");
  const notesHeading = viewRegion(page, "Notatki").getByRole("heading", {
    name: "Notatki",
    level: 2,
  });
  await expect(notesHeading).toBeVisible();
  await expect(notesHeading).toBeFocused();
  await openView(page, "Zawodnicy");
  await expect(page.locator("#results-title")).toBeFocused();
  await expectYoungestFirst(page);
  await expect.poll(async () => firstVisiblePlayer(page)).toBe(before);
  await expect.poll(async () => scroll.evaluate((element) => element.scrollTop)).toBe(offset);
  return { before, after: await firstVisiblePlayer(page), offset };
};

/** Scrolls down, sorts by another column, visits the notes and returns: offset and first row stay. */
const keepsListPlaceAfterSort = async (page: Page) => {
  await loadDatabase(page);
  const scroll = page.locator(".scroll");
  await scroll.evaluate((element) => {
    element.scrollTo(0, 700);
  });
  const offset = await scroll.evaluate((element) => element.scrollTop);
  expect(offset).toBeGreaterThan(0);
  await sortYoungestFirst(page);
  const afterSort = await firstVisiblePlayer(page);
  expect(afterSort).not.toBeNull();
  await expect.poll(async () => scroll.evaluate((element) => element.scrollTop)).toBe(offset);

  await openView(page, "Notatki");
  await expect(
    viewRegion(page, "Notatki").getByRole("heading", { name: "Notatki", level: 2 }),
  ).toBeFocused();
  await openView(page, "Zawodnicy");
  await expect(page.locator("#results-title")).toBeFocused();
  await expectYoungestFirst(page);
  await expect.poll(async () => firstVisiblePlayer(page)).toBe(afterSort);
  await expect.poll(async () => scroll.evaluate((element) => element.scrollTop)).toBe(offset);
  return { afterSort, offset };
};

/** Lets the page draw twice, so a render set off before has finished. */
const settle = (page: Page) =>
  page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });

const NAVIGATION_VIEWPORTS = [
  ["wide", { viewport: { width: 1280, height: 800 } }],
  ["phone", PHONE],
] as const;

for (const [name, options] of NAVIGATION_VIEWPORTS) {
  test.describe(`navigation, ${name}`, () => {
    test.use(options);

    test("draws a white focus ring inside the green heads", async ({ page }) => {
      await loadDatabase(page);
      const head = page.locator(".players thead button, .player-rows-header button").nth(1);
      await head.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await expect(head).toBeFocused();
      await expect(head).toHaveCSS("outline-color", "rgb(255, 255, 255)");
      await expect(head).toHaveCSS("outline-offset", "-3px");
    });

    test("keeps the focus in the list when a font loads late", async ({ page }) => {
      await loadDatabase(page);
      const player = page.locator(".scroll [data-player-id]").first();
      await player.focus();
      await player.evaluate((button) => {
        button.setAttribute("data-before", "");
        document.fonts.dispatchEvent(new Event("loadingdone"));
      });
      await settle(page);
      await expect(player).toBeFocused();
      // The list is measured again once the focus is elsewhere.
      await expect(page.locator("[data-before]")).toHaveCount(1);
      await viewButton(page, "Zawodnicy").focus();
      await expect(page.locator("[data-before]")).toHaveCount(0);
    });

    test("keeps the sort and scroll place across views", async ({ page }) => {
      const place = await keepsListPlace(page);
      expect(place.after).toBe(place.before);
      expect(place.offset).toBeGreaterThan(0);
    });

    test("keeps the scroll place when the result changes before another view", async ({ page }) => {
      const place = await keepsListPlaceAfterSort(page);
      expect(place.offset).toBeGreaterThan(0);
    });
  });
}

/** The page's own width and the main area fit; a view inside main does not scroll sideways either. */
const sidewaysOf = (page: Page) =>
  page.evaluate(() => {
    const main = document.querySelector("main");
    const view = document.querySelector("main .view, main .start");
    return {
      page: (document.scrollingElement?.scrollWidth ?? 0) - window.innerWidth,
      main: main === null ? 0 : main.scrollWidth - main.clientWidth,
      view: view === null ? 0 : view.scrollWidth - view.clientWidth,
    };
  });

/** Opens a view at 320 px, waits for it to be the current one, checks axe and returns its overflow. */
const checkViewAt320 = async (page: Page, view: string) => {
  await openView(page, view);
  await expect(viewButton(page, view)).toHaveAttribute("aria-current", "page");
  await expectNoAxeViolations(page);
  return sidewaysOf(page);
};

/** Every tab name fits its button at 320 px, wraps or shrinks its padding, never ellipsis. */
const expectTabsFit = async (page: Page) => {
  const buttons = page.getByRole("navigation", { name: "Główna" }).getByRole("button");
  await expect(buttons).toHaveText(["Zawodnicy", "Notatki", "Lista życzeń", "Mój klub", "Pliki"]);
  const tabs = await buttons.evaluateAll((elements) =>
    elements.map((element) => {
      const box = element.getBoundingClientRect();
      return {
        left: box.left,
        right: box.right,
        height: box.height,
        overflow: element.scrollWidth - element.clientWidth,
      };
    }),
  );
  for (const tab of tabs) {
    expect(tab.left).toBeGreaterThanOrEqual(0);
    expect(tab.right).toBeLessThanOrEqual(320.5);
    expect(tab.height).toBeGreaterThanOrEqual(44);
    expect(tab.overflow).toBeLessThanOrEqual(1);
  }
  return buttons;
};

test.describe("views at 320 px", () => {
  test.use({ ...PHONE, viewport: { width: 320, height: 844 } });

  // Two scans per test on a slow WebKit: the list and the notes, the wish list and the club, the files.
  test("fits the tab names, the list and the notes", async ({ page }) => {
    await loadCareer(page);
    await expectTabsFit(page);
    expect(await checkViewAt320(page, "Zawodnicy")).toEqual({ page: 0, main: 0, view: 0 });
    expect(await checkViewAt320(page, "Notatki")).toEqual({ page: 0, main: 0, view: 0 });
  });

  test("fits the wish list and the club", async ({ page }) => {
    await loadCareer(page);
    expect(await checkViewAt320(page, "Lista życzeń")).toEqual({ page: 0, main: 0, view: 0 });
    expect(await checkViewAt320(page, "Mój klub")).toEqual({ page: 0, main: 0, view: 0 });
  });

  test("fits the files view", async ({ page }) => {
    await loadCareer(page);
    expect(await checkViewAt320(page, "Pliki")).toEqual({ page: 0, main: 0, view: 0 });
  });
});
