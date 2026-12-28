// Shared steps of the browser tests: loading the synthetic game, reading the store, and the `test` every
// spec imports, which carries the security policy guard.
import { AxeBuilder } from "@axe-core/playwright";
import { test as base, expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { SYNTHETIC_DB_PATH, SYNTHETIC_SAVE_PATHS } from "../scripts/write-synthetic-db.ts";

export { expect };

// The preview serves the production headers (public/_headers): every journey must run without breaking
// the security policy. The page reports what the browser blocks to the test process, so a report made
// before a reload or a navigation still counts.
export const test = base.extend<{ securityPolicy: undefined }>({
  securityPolicy: [
    async ({ page, javaScriptEnabled }, use, testInfo) => {
      const blocked: string[] = [];
      await page.exposeFunction("reportBlocked", (entry: string) => {
        blocked.push(entry);
      });
      await page.addInitScript(() => {
        document.addEventListener("securitypolicyviolation", (event) => {
          // WebKit reports the inline styles of a <select>'s own internal parts as blocked; the element
          // renders pixel for pixel the same with and without the policy (checked 2026-11-03).
          const webKitSelect =
            event.effectiveDirective === "style-src-attr" &&
            event.target instanceof HTMLSelectElement;
          const report: unknown = Reflect.get(window, "reportBlocked");
          if (!webKitSelect && typeof report === "function") {
            void Reflect.apply(report, window, [`${event.effectiveDirective} ${event.blockedURI}`]);
          }
        });
      });
      await use(undefined);
      // A skipped test opened no page to check.
      if (testInfo.status === "skipped") return;
      // A frame later the reports of the test's last action have reached the test process. A closed page,
      // or one without scripts (no frames run, and no report is sent), has nothing left to report.
      if (javaScriptEnabled && !page.isClosed()) {
        await page.evaluate(async () => new Promise(requestAnimationFrame));
      }
      expect(blocked).toEqual([]);
    },
    { auto: true },
  ],
});

/** The phone the phone specs use. */
export const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true } as const;

/** The desktop the wide-screen specs use. */
export const WIDE = { viewport: { width: 1280, height: 800 } } as const;

/** Runs `action` for each item one after another, without an awaited loop in a spec. */
export const sequentially = <T>(
  items: readonly T[],
  action: (item: T) => Promise<void>,
): Promise<void> =>
  items.reduce<Promise<void>>(
    (previous, item) => previous.then(() => action(item)),
    Promise.resolve(),
  );

/** Runs in the page before its scripts: the root font at 32 px, as a browser's larger text sets it. */
export const enlargeText = () => {
  document.addEventListener("DOMContentLoaded", () => {
    document.documentElement.style.fontSize = "32px";
  });
};

/** Picks a game file once the input is enabled: setInputFiles also fills a disabled input, and a pick
 * made before the app opens its worker is lost (a user cannot pick there). */
export const pickGame = async (page: Page, files: Parameters<Locator["setInputFiles"]>[0]) => {
  const input = page.getByLabel("Wybierz obraz ISO lub fifa.db");
  await expect(input).toBeEnabled();
  await input.setInputFiles(files);
};

export const loadDatabase = async (page: Page) => {
  await page.goto("/");
  await pickGame(page, SYNTHETIC_DB_PATH);
  // A picked game stays on the start screen, so a save or language can follow. The button counts the
  // players the list shows (no legends), with a thousands separator.
  await page.getByRole("button", { name: "Pokaż zawodników (62)" }).click();
  await expectCount(page, "62\u00a0zawodników");
};

/**
 * A stored record, read in the page from the app's IndexedDB store. It fails rather than hangs when the
 * store cannot be opened, and never creates it: an empty database would stop the app's own upgrade.
 */
export const readStored = async (key: string): Promise<unknown> =>
  new Promise((resolve, reject) => {
    const open = indexedDB.open("psp-fifa10-scout");
    open.addEventListener("error", () => {
      reject(open.error ?? new Error("the store did not open"));
    });
    open.addEventListener("blocked", () => {
      reject(new Error("the store is blocked by another connection"));
    });
    open.addEventListener("upgradeneeded", () => {
      open.transaction?.abort();
      reject(new Error("the store is not created yet"));
    });
    open.addEventListener("success", () => {
      const read = open.result.transaction("kv");
      read.addEventListener("error", () => {
        reject(read.error ?? new Error("the record could not be read"));
      });
      const get = read.objectStore("kv").get(key);
      get.addEventListener("success", () => {
        // A connection left open can hold WebKit's store on an old state across a reload.
        open.result.close();
        resolve(get.result);
      });
    });
  });

/** The stored column choices as JSON, "{}" when there are none. */
export const storedColumns = async (page: Page): Promise<string> => {
  const stored = await page.evaluate(readStored, "preferences");
  const value: unknown = Reflect.get(Object(stored), "value");
  return JSON.stringify(Reflect.get(Object(value), "columns") ?? {});
};

/** Waits until the stored record under the key matches: a reload before the IndexedDB write commits
 * would restore the previous state (a fast CI runner reloads within that window). */
export const expectStored = async (page: Page, key: string, partial: Record<string, unknown>) => {
  await expect.poll(async () => page.evaluate(readStored, key)).toMatchObject(partial);
};

/** Waits until the stored preferences have no search text: a reload before that restores the old search. */
export const expectStoredSearchCleared = async (page: Page) => {
  await expect
    .poll(async () => {
      const stored = await page.evaluate(readStored, "preferences");
      return JSON.stringify(stored).includes('"text"');
    })
    .toBe(false);
};

/** Writes a record into the app's IndexedDB store, run in the page like `readStored`. */
export const writeStored = async ([key, value]: readonly [string, unknown]): Promise<void> =>
  new Promise((resolve, reject) => {
    // The same opening as readStored's: page.evaluate sends each function alone, so they cannot share it.
    /* jscpd:ignore-start */
    const open = indexedDB.open("psp-fifa10-scout");
    open.addEventListener("error", () => {
      reject(open.error ?? new Error("the store did not open"));
    });
    open.addEventListener("blocked", () => {
      reject(new Error("the store is blocked by another connection"));
    });
    open.addEventListener("upgradeneeded", () => {
      open.transaction?.abort();
      reject(new Error("the store is not created yet"));
    });
    /* jscpd:ignore-end */
    open.addEventListener("success", () => {
      const write = open.result.transaction("kv", "readwrite");
      write.addEventListener("abort", () => {
        reject(write.error ?? new Error("the record was not written"));
      });
      write.objectStore("kv").put(value, key);
      write.addEventListener("complete", () => {
        open.result.close();
        resolve();
      });
    });
  });

/** The box of an element; fails when it is not drawn. */
export const drawnBox = async (locator: Locator) => {
  const box = await locator.boundingBox();
  if (box === null) throw new Error(`not drawn: ${locator.toString()}`);
  return box;
};

/** The horizontal centre of an element, NaN when it is not shown. */
export const centre = async (locator: Locator): Promise<number> => {
  const box = await locator.boundingBox();
  return box === null ? Number.NaN : box.x + box.width / 2;
};

/** The widths of the table's header cells. */
export const headerWidths = async (page: Page): Promise<number[]> =>
  page
    .locator("table.players thead th")
    .evaluateAll((cells) => cells.map((cell) => cell.getBoundingClientRect().width));

export const expectCount = async (page: Page, text: string) => {
  await expect(page.locator("p.count")).toHaveText(text);
};

/** The full filter panel, open in the card's place (wide) or as the screen above the tab bar (phone). */
export const filterPanel = (page: Page) => page.locator(".filter-panel");

/** Opens whichever filter panel button the current layout shows, and returns the panel. */
export const openFilterPanel = async (page: Page) => {
  if ((await filterPanel(page).count()) === 0) {
    const phone = page.getByRole("button", { name: /^Filtry/u });
    const opener =
      (await phone.count()) > 0 ? phone : page.getByRole("button", { name: /^Więcej filtrów/u });
    await opener.click();
  }
  const panel = filterPanel(page);
  await expect(panel).toBeVisible();
  return panel;
};

/** Opens the filter section of this exact title (a column or a field may share its words). */
export const openSection = async (scope: Page | Locator, title: string) => {
  const panel = "goto" in scope ? await openFilterPanel(scope) : scope;
  await panel.locator(".fold > details > summary").getByText(title, { exact: true }).click();
};

/** Opens every collapsed filter section. */
export const expandSections = async (page: Page) => {
  const panel = await openFilterPanel(page);
  await panel.locator(".fold > details").evaluateAll((sections) => {
    for (const section of sections) section.setAttribute("open", "");
  });
  await expect(panel.locator(".fold-body:empty")).toHaveCount(0);
};

/** The synthetic game with its career save, on the list. */
export const loadCareer = async (page: Page) => {
  await page.goto("/");
  await pickGame(page, SYNTHETIC_DB_PATH);
  await page.getByLabel("Wybierz DATA.BIN i PARAM.SFO").setInputFiles([...SYNTHETIC_SAVE_PATHS]);
  await page.getByRole("button", { name: /^Pokaż zawodników/u }).click();
};

/** Neither the page, the open dialog nor the player card scrolls sideways. */
export const expectNoHorizontalOverflow = async (page: Page) => {
  const overflow = await page.evaluate(() =>
    [".dialog-body", ".card-scroll", ".card-sheet"].map((selector) => {
      const element = document.querySelector(selector);
      return element === null ? 0 : element.scrollWidth - element.clientWidth;
    }),
  );
  const pageOverflow =
    (await page.evaluate(() => document.scrollingElement?.scrollWidth ?? 0)) -
    (page.viewportSize()?.width ?? 0);
  expect([pageOverflow, ...overflow]).toEqual([0, 0, 0, 0]);
};

/** The open player's card: an aside labelled by his name (the list on a phone is inert behind it). */
export const playerCard = (page: Page, name?: string | RegExp): Locator =>
  page.getByRole(
    "complementary",
    name === undefined ? {} : { name, exact: typeof name === "string" },
  );

/** Opens one of the card's folded sections, unless it is already open. */
export const openCardSection = async (card: Locator, title: string) => {
  const summary = card.locator("summary").filter({ hasText: title });
  const open = await summary.evaluate((element) => element.parentElement?.hasAttribute("open"));
  if (open !== true) await summary.click();
};

/** Opens every folded section of the card, one after another as each click changes the card. */
export const openAllCardSections = async (card: Locator) => {
  const titles = await card.locator("summary").allInnerTexts();
  await titles.reduce<Promise<void>>(
    (previous, title) => previous.then(() => openCardSection(card, title)),
    Promise.resolve(),
  );
};

/** The player id of the first phone row fully inside the list's viewport. */
export const firstPhoneRow = (page: Page): Promise<string | null> =>
  page.evaluate(() => {
    const box = document.querySelector(".phone-scroll")?.getBoundingClientRect();
    if (box === undefined) return null;
    const row = [...document.querySelectorAll(".player-row")].find((element) => {
      const rowBox = element.getBoundingClientRect();
      return rowBox.top >= box.top && rowBox.bottom <= box.bottom;
    });
    return row?.getAttribute("data-player-id") ?? null;
  });

/** The big rating badge of the card's score strip under `label`. */
export const cardRating = (card: Locator, label: string): Locator =>
  card
    .locator(".score")
    .filter({ has: card.page().getByText(label, { exact: true }) })
    .locator(".rating");

export const expectNoAxeViolations = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
};

/** The horizontal scroll of an element; runs in the page. */
export const scrollLeftOf = (element: Element) => element.scrollLeft;

/** Scrolls an element to its right end; runs in the page. */
export const scrollToEnd = (element: Element) => {
  element.scrollTo(element.scrollWidth, 0);
};

/** The first row's cell in the column whose heading starts with the text. */
export const firstCellOf = async (page: Page, heading: string) => {
  const headings = await page.locator("thead th").allTextContents();
  // A sorted column's heading starts with its direction mark.
  const index = headings.findIndex((text) => text.replace(/^[▲▼]/u, "").startsWith(heading));
  expect(index).toBeGreaterThan(0);
  return page.locator("tbody tr[aria-rowindex]").first().locator("th, td").nth(index);
};

/** Opens the "Kolumny" panel above the table and returns it; the panel is not modal. */
export const openColumns = async (page: Page) => {
  const button = page.getByRole("button", { name: "Kolumny", exact: true });
  if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
  return page.getByRole("group", { name: "Kolumny" });
};

/** Shows or hides a column (or adds one) through the "Kolumny" panel's checkbox. */
export const chooseColumn = async (page: Page, label: string) => {
  const panel = await openColumns(page);
  await panel.getByRole("checkbox", { name: label, exact: true }).click();
};

/** The measured width of the phone table's pinned first column, narrowed to 60 % of a narrow list. */
export const pinnedWidth = async (page: Page): Promise<number> => {
  const list = await page.locator(".phone-scroll").evaluate((element) => element.clientWidth);
  return Math.min(236, list * 0.6);
};

/** The phone's "Sortuj" list of the orders no column head offers. */
export const phoneSort = (page: Page) => page.getByLabel("Sortuj", { exact: true });

/** A view's button in the navigation: the green bar on wide, the tab bar on a phone. */
export const viewButton = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Główna" }).getByRole("button", { name, exact: true });

/** Presses a view in the navigation and waits for it to be the current one. */
export const openView = async (page: Page, name: string) => {
  const button = viewButton(page, name);
  await button.click();
  await expect(button).toHaveAttribute("aria-current", "page");
};

/** Phone: loads the database, stores a record and opens one view, returning that view's region. */
export const openStoredView = async (page: Page, view: string, key: string, value: unknown) => {
  await loadDatabase(page);
  await page.evaluate(writeStored, [key, value] as const);
  await page.reload();
  await viewButton(page, view).tap();
  return viewRegion(page, view);
};

/** A view's region, named by its heading. */
export const viewRegion = (page: Page, name: string) =>
  page.getByRole("region", { name, exact: true });

/** Phone: opens the filter dialog and returns it. */
export const openFilters = async (page: Page) => {
  await page.getByRole("button", { name: /^Filtry/u }).click();
  return page.getByRole("dialog", { name: "Filtry" });
};

/** Searches the list by the text in the search box above it. */
export const filterBySearch = async (page: Page, text: string) => {
  await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill(text);
};

/** Phone: searches the list by the surname and opens the one player's card. */
const openSearchedPlayer = async (page: Page, search: string, name: string) => {
  await filterBySearch(page, search);
  await page.locator(".player-row", { hasText: name }).tap();
  return playerCard(page, name);
};

/** Phone with a career: loads it, searches by the surname and opens the one player's card. */
export const openCareerSearchCard = async (page: Page, search: string, name: string) => {
  await loadCareer(page);
  return openSearchedPlayer(page, search, name);
};

/** Phone: filters by these attributes from 10 up through the filter dialog, a column for each. */
export const filterByAttributes = async (page: Page, ...labels: readonly string[]) => {
  const dialog = await openFilters(page);
  await dialog.getByText("Atrybuty", { exact: true }).click();
  for (const label of labels) {
    // One after another: each choice adds the field the next line fills.
    // oxlint-disable-next-line no-await-in-loop -- the steps depend on each other
    await dialog.getByLabel("Dodaj atrybut").selectOption({ label });
    // Exact: "Szybkość" would also name "Szybkość nauki" in the open development section.
    // oxlint-disable-next-line no-await-in-loop -- the steps depend on each other
    await dialog.getByRole("group", { name: label, exact: true }).getByLabel("od").fill("10");
  }
  await dialog.getByRole("button", { name: "Zamknij" }).click();
};

/**
 * Messi's card from the list on the narrowest phone with the potential shown and the text enlarged:
 * there the toolbar and the filters above once took the whole screen and left the list without rows.
 */
export const openCardEnlarged = async (page: Page) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await loadCareer(page);
  await showPotential(page);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "32px";
  });
  await page.getByRole("button", { name: /^Lionel Messi/u }).click();
  return playerCard(page, "Lionel Messi");
};

/** Shows the potential through the filter panel (closing it on a phone, as before). */
export const showPotential = async (page: Page) => {
  const open = await openFilterPanel(page);
  await open.getByRole("checkbox", { name: "Pokaż potencjał" }).check();
  if ((await page.getByRole("button", { name: /^Filtry/u }).count()) > 0)
    await open.getByRole("button", { name: "Zamknij" }).click();
};

/**
 * The value a player card shows for a label; a space in the label also matches a non-breaking one. A
 * label with an explanation is followed by its "?" and the explanation's hidden text.
 */
export const cardValue = (card: Locator, label: string) => {
  // The label is literal text: "(KR)" or "(€)" must not turn into regex groups.
  const literal = label.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);
  return card
    .locator(".facts > div")
    .filter({
      has: card
        .page()
        .getByRole("term")
        .filter({
          hasText: new RegExp(`^${literal.replaceAll(" ", String.raw`\s`)}(?:\\?[\\s\\S]*)?$`, "u"),
        }),
    })
    .getByRole("definition");
};

/** "Resetuj" in the filter panel's bottom bar, then the same button again to confirm the question. */
export const resetSettings = async (page: Page) => {
  await openFilterPanel(page);
  const bar = page.locator(".dock");
  await bar.getByRole("button", { name: "Resetuj" }).click();
  await bar.getByRole("button", { name: "Resetuj" }).click();
};

/**
 * Where the fade at the right edge of the phone list starts on screen: the header's visible right edge (a
 * scrollbar gutter left out) less the fade's rendered width.
 */
export const fadeStart = async (page: Page): Promise<number> =>
  page.locator(".player-rows-header").evaluate((header) => {
    const list = header.closest(".phone-list");
    if (!(header instanceof HTMLElement) || list === null) return Number.NEGATIVE_INFINITY;
    const fade = Number.parseFloat(getComputedStyle(list, "::after").width);
    return header.getBoundingClientRect().left + header.clientWidth - fade;
  });

/** Whether the page stands at a full-screen layer's own history entry. */
export const layerInHistory = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const state: unknown = history.state;
    return typeof state === "object" && state !== null && "layerOpen" in state
      ? Reflect.get(state, "layerOpen") === true
      : false;
  });
