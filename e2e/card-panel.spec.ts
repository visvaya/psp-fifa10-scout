import type { Locator, Page } from "@playwright/test";
import {
  expect,
  firstPhoneRow,
  layerInHistory,
  loadCareer,
  loadDatabase,
  openCardEnlarged,
  openCardSection,
  openCareerSearchCard,
  PHONE,
  playerCard,
  test,
  viewButton,
  WIDE,
} from "./support.ts";

/** The card stands at the right of the main area, 400 px wide. */
const expectBeside = async (page: Page, card: Locator) => {
  const [cardBox, mainBox] = await Promise.all([
    card.boundingBox(),
    page.locator("main").boundingBox(),
  ]);
  expect(Math.round(cardBox?.width ?? 0)).toBe(400);
  expect(cardBox?.x ?? 0).toBeGreaterThanOrEqual((mainBox?.x ?? 0) + (mainBox?.width ?? 0) - 1);
};

/** Opens Paweł Brożek's row in a view's region. */
const openBrozek = (region: Locator) =>
  region.getByRole("button", { name: "Paweł Brożek", exact: true }).click();

/** Filters the wide table by the surname and returns the player's row button. */
const searchRow = async (page: Page, name: string, search: string) => {
  await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill(search);
  return page.getByRole("button", { name });
};

/** Loads the database, searches for Paweł Brożek and returns his row button. */
const loadBrozekRow = async (page: Page) => {
  await loadDatabase(page);
  return searchRow(page, "Paweł Brożek", "brozek");
};

/** Opens the player whose name is given in the list's search, on a wide screen. */
const openByName = async (page: Page, name: string, search: string) => {
  await (await searchRow(page, name, search)).click();
  return playerCard(page, name);
};

/** Opens a view and the player's row in it (or the first pitch player), expecting the card beside it. */
const expectCardInView = async (
  page: Page,
  view: string,
  open: (region: Locator) => Promise<void>,
  name?: string,
) => {
  await viewButton(page, view).click();
  await open(page.getByRole("region", { name: view, exact: true }));
  const card = playerCard(page, name);
  await expect(card).toBeVisible();
  await expectBeside(page, card);
  return card;
};

/** The ids of the visible rows of the wide table, top to bottom. */
const visibleRows = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const list = document.querySelector(".scroll")?.getBoundingClientRect();
    const head = document.querySelector(".scroll thead th")?.getBoundingClientRect().bottom;
    if (list === undefined || head === undefined) return [];
    return [...document.querySelectorAll(".scroll tbody tr[aria-rowindex] button.who")]
      .filter((row) => {
        const box = row.getBoundingClientRect();
        // Not the rows under the sticky head: a click would scroll them clear of it.
        return box.top >= head && box.bottom <= list.bottom;
      })
      .map((row) => row.getAttribute("data-player-id") ?? "");
  });

/** The row button of the wide table with this player id. */
const rowButton = (page: Page, id: string) =>
  page.locator(`.scroll tbody tr[aria-rowindex] button.who[data-player-id="${id}"]`);

/** The length of the browser's history. */
const historyLength = (page: Page): Promise<number> => page.evaluate(() => history.length);

/** Loads the database and scrolls the wide table down, returning it, its place and a visible row. */
const scrolledTable = async (page: Page) => {
  await loadDatabase(page);
  const list = page.locator(".scroll");
  const before = await visibleRows(page);
  await list.evaluate((element) => {
    element.scrollTo(0, 600);
  });
  const place = await list.evaluate((element) => element.scrollTop);
  expect(place).toBeGreaterThan(0);
  // The virtual rows follow the scroll a frame later.
  await expect.poll(async () => visibleRows(page)).not.toEqual(before);
  return { list, place };
};

test.describe("the card beside the list", () => {
  test.use(WIDE);

  // The card is an aside at the right of the list, 400 px wide, scrolling on its own; the list keeps
  // its scroll place when it opens.
  test("stands at the right, 400 px wide, keeping the list's scroll place", async ({ page }) => {
    const { list, place } = await scrolledTable(page);
    const [firstId] = await visibleRows(page);
    expect(firstId).toBeDefined();
    await rowButton(page, firstId ?? "").click();
    const card = playerCard(page);
    await expect(card).toBeVisible();
    await expectBeside(page, card);
    await expect(card.locator(".card-scroll")).toHaveCSS("overflow-y", "auto");
    expect(await list.evaluate((element) => element.scrollTop)).toBe(place);
    await expect(page.locator("tbody tr.row-open")).toHaveCount(1);
  });

  // Another player swaps the card in place; the list keeps its place and the open sections stay.
  test("swaps players keeping the list place and the open sections", async ({ page }) => {
    const { list, place } = await scrolledTable(page);
    const ids = await visibleRows(page);
    expect(ids.length).toBeGreaterThan(1);
    const first = rowButton(page, ids[0] ?? "");
    const second = rowButton(page, ids[1] ?? "");
    const firstName = await first.locator(".who-name").innerText();
    const secondName = await second.locator(".who-name").innerText();
    await first.click();
    const card = playerCard(page);
    await expect(card.getByRole("heading", { level: 2 })).toHaveText(firstName);
    await openCardSection(card, "Atrybuty");
    await expect(card.locator("details#attributes")).toHaveAttribute("open", "");
    await second.click();
    await expect(card.getByRole("heading", { level: 2 })).toHaveText(secondName);
    await expect(card.locator("details#attributes")).toHaveAttribute("open", "");
    expect(await list.evaluate((element) => element.scrollTop)).toBe(place);
    await expect(page.locator("tbody tr.row-open")).toHaveCount(1);
  });
});

test.describe("the card beside the other views", () => {
  test.use(WIDE);

  // The same aside stands at the right of the notes, the wish list and the club views.
  test("stands at the right of the notes, wish list and club views too", async ({ page }) => {
    await loadCareer(page);
    await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill("brozek");
    await page.getByRole("button", { name: "Paweł Brożek" }).click();
    const card = playerCard(page, "Paweł Brożek");
    await card.getByRole("button", { name: "Dodaj notatkę" }).click();
    await card.getByRole("textbox", { name: "Twoja notatka", exact: true }).fill("Notatka");
    await card.getByRole("button", { name: "Dodaj do listy" }).click();
    await card.getByRole("button", { name: "Zamknij" }).click();

    const noteCard = await expectCardInView(page, "Notatki", openBrozek, "Paweł Brożek");
    await page.keyboard.press("Escape");
    await expect(noteCard).toHaveCount(0);
    const wishCard = await expectCardInView(page, "Lista życzeń", openBrozek, "Paweł Brożek");
    await page.keyboard.press("Escape");
    await expect(wishCard).toHaveCount(0);
    const clubCard = await expectCardInView(page, "Mój klub", (club) =>
      club.locator(".eleven-list [data-player-id]").first().click(),
    );
    await expect(clubCard.getByRole("heading", { level: 2 })).toBeVisible();
  });
});

test.describe("the card's focus and window changes", () => {
  test.use(WIDE);

  // Keyboard openings put the keyboard on the card's heading; mouse openings leave it on the row.
  // Closing returns it to the row.
  test("moves the focus to the heading only from the keyboard, and back to the row on close", async ({
    page,
  }) => {
    const row = await loadBrozekRow(page);
    await row.focus();
    await page.keyboard.press("Enter");
    const card = playerCard(page, "Paweł Brożek");
    const heading = card.getByRole("heading", { level: 2, name: "Paweł Brożek" });
    await expect(heading).toBeFocused();
    await card.getByRole("button", { name: "Zamknij" }).click();
    await expect(card).toHaveCount(0);
    await expect(row).toBeFocused();
    await row.click();
    await expect(card).toBeVisible();
    await expect(heading).not.toBeFocused();
    await expect(row).toBeFocused();
    // In a narrow window the card covers the row, so the focus moves into the card.
    await page.setViewportSize(PHONE.viewport);
    await expect(heading).toBeFocused();
    await page.setViewportSize(WIDE.viewport);
    await page.keyboard.press("Escape");
    await expect(card).toHaveCount(0);
    await expect(row).toBeFocused();
  });

  // Wide and narrow share the same card: resizing keeps the player and the open sections, and the
  // phone's history entry is added once.
  test("keeps the open player through window changes and adds one history entry", async ({
    page,
  }) => {
    await loadDatabase(page);
    const card = await openByName(page, "Paweł Brożek", "brozek");
    await openCardSection(card, "Profil i cechy");
    const before = await historyLength(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(card.getByRole("button", { name: "Zawodnicy" })).toBeVisible();
    await expect.poll(() => historyLength(page)).toBe(before + 1);
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(card.getByRole("button", { name: "Zawodnicy" })).toHaveCount(0);
    await expect(card.getByRole("heading", { level: 2 })).toHaveText("Paweł Brożek");
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(card.getByRole("button", { name: "Zawodnicy" })).toBeVisible();
    await expect(card.getByRole("heading", { level: 2 })).toHaveText("Paweł Brożek");
    await expect(card.locator("details#profile")).toHaveAttribute("open", "");
    await expect.poll(() => historyLength(page)).toBe(before + 1);
    await page.goBack();
    await expect(card).toHaveCount(0);
  });
});

test.describe("the phone card", () => {
  test.use(PHONE);

  // The card fills the screen above the tab bar and its back button names the view it came from;
  // the browser's back closes it too.
  test("fills the screen above the tabs, names its back button by view, and closes on back", async ({
    page,
  }) => {
    const card = await openCareerSearchCard(page, "brozek", "Paweł Brożek");
    await expect(card).toBeVisible();
    await expect(card.getByRole("heading", { level: 2 })).toBeFocused();
    await card.getByRole("button", { name: "Dodaj notatkę" }).tap();
    await card.getByRole("textbox", { name: "Twoja notatka", exact: true }).fill("Do obserwacji");
    await card.getByRole("button", { name: "Dodaj do listy" }).tap();
    const [cardBox, tabsBox] = await Promise.all([
      card.boundingBox(),
      page.locator(".tabs").boundingBox(),
    ]);
    expect(Math.round(cardBox?.x ?? -1)).toBe(0);
    expect(Math.round(cardBox?.width ?? 0)).toBe(390);
    expect((cardBox?.y ?? 0) + (cardBox?.height ?? 0)).toBeLessThanOrEqual(
      (tabsBox?.y ?? 1000) + 1,
    );
    await card.getByRole("button", { name: "Zawodnicy" }).tap();
    await expect(card).toHaveCount(0);

    // Notes view: its back button says "Notatki"; the browser's back closes the card there.
    await viewButton(page, "Notatki").tap();
    await page.getByRole("button", { name: "Paweł Brożek", exact: true }).tap();
    const noteCard = playerCard(page, "Paweł Brożek");
    await expect(noteCard.getByRole("button", { name: "Notatki" })).toBeVisible();
    await page.goBack();
    await expect(noteCard).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 2, name: "Notatki" })).toBeVisible();

    // Wish list view: the back button says "Lista życzeń".
    await viewButton(page, "Lista życzeń").tap();
    await page.getByRole("button", { name: "Paweł Brożek", exact: true }).tap();
    const wishCard = playerCard(page, "Paweł Brożek");
    await expect(wishCard.getByRole("button", { name: "Lista życzeń" })).toBeVisible();
    await wishCard.getByRole("button", { name: "Lista życzeń" }).tap();
    await expect(wishCard).toHaveCount(0);

    // Club view: the back button says "Mój klub".
    await viewButton(page, "Mój klub").tap();
    await page.locator(".pitch [data-player-id]").first().tap();
    const clubCard = playerCard(page);
    await expect(clubCard.getByRole("button", { name: "Mój klub" })).toBeVisible();
    await clubCard.getByRole("button", { name: "Mój klub" }).tap();
    await expect(clubCard).toHaveCount(0);
  });
});

test.describe("the card in enlarged text on a phone", () => {
  test.use(PHONE);

  // On the narrowest phone with enlarged text the card wraps its title, buttons and facts instead of
  // scrolling sideways: there the focused heading scrolled the chart's title and plot out of view.
  test("keeps the card and its chart without a sideways scroll", async ({ page }) => {
    const enlarged = await openCardEnlarged(page);
    const sideways = (selector: string) =>
      page
        .locator(selector)
        .last()
        .evaluate((element) => element.scrollWidth - element.clientWidth);
    await expect(enlarged).toBeVisible();
    expect(await sideways(".card-scroll")).toBe(0);
    expect(await sideways(".card-sheet")).toBe(0);
    await enlarged.getByRole("button", { name: /^Powiększ wykres: /u }).click();
    const chart = page.getByRole("dialog", { name: /^Krzywa rozwoju: /u });
    await expect(chart.locator(".chart-plot > svg")).toBeVisible();
    expect(await sideways("dialog[open]")).toBe(0);
  });
});

test.describe("the open card on a phone", () => {
  test.use(PHONE);

  // The card lies over the list, which is inert behind it and keeps its scroll place; the card itself
  // scrolls on its own.
  test("leaves the list inert and in its scroll place while the card is open", async ({ page }) => {
    await loadDatabase(page);
    const [list, main] = [page.locator(".scroll"), page.locator("main")];
    const first = await firstPhoneRow(page);
    expect(first).not.toBeNull();
    await list.evaluate((element) => {
      element.scrollTo(0, 500);
    });
    const place = await list.evaluate((element) => element.scrollTop);
    expect(place).toBeGreaterThan(0);
    // The virtual rows follow the scroll a frame later.
    await expect.poll(async () => firstPhoneRow(page)).not.toBe(first);
    const row = await firstPhoneRow(page);
    expect(row).not.toBeNull();
    await page.locator(`.player-row[data-player-id="${String(row)}"]`).click();
    const card = playerCard(page);
    await expect(card).toBeVisible();
    await expect(main).toHaveJSProperty("inert", true);
    await expect(list).toHaveCSS("overflow-y", "auto");
    expect(await list.evaluate((element) => element.scrollTop)).toBe(place);
    await expect(card.locator(".card-scroll")).toHaveCSS("overflow-y", "auto");
    await card.getByRole("button", { name: "Zawodnicy" }).click();
    await expect(card).toHaveCount(0);
    await expect(main).toHaveJSProperty("inert", false);
    expect(await list.evaluate((element) => element.scrollTop)).toBe(place);
  });
});

/** The next time a layer steps back, the second player opens before the step arrives. */
const openSecondBeforeStepBack = () => {
  const back = history.back.bind(history);
  window.addEventListener(
    "popstate",
    () => {
      document.body.setAttribute("data-went-back", "");
    },
    true,
  );
  history.back = () => {
    history.back = back;
    back();
    document.querySelectorAll<HTMLElement>(".phone-list [data-player-id]")[1]?.click();
  };
};

const cardBack = (page: Page) => playerCard(page).getByRole("button", { name: "Zawodnicy" });

/**
 * Opens the second card while the first one's step back is on its way, then closes it this way. A step back too many
 * would leave the tool: the caller checks that the list still shows.
 */
const closeSecondCard = async (page: Page, close: () => Promise<unknown>) => {
  await loadDatabase(page);
  await page.locator(".phone-list [data-player-id]").first().tap();
  const heading = playerCard(page).getByRole("heading", { level: 2 });
  const first = await heading.innerText();
  await page.evaluate(openSecondBeforeStepBack);
  await cardBack(page).tap();
  await expect(page.locator("body")).toHaveAttribute("data-went-back", "");
  await expect(heading).toBeVisible();
  await expect(heading).not.toHaveText(first);
  await expect.poll(async () => layerInHistory(page)).toBe(true);
  await close();
  await expect(heading).toHaveCount(0);
  await expect.poll(async () => layerInHistory(page)).toBe(false);
};

test.describe("two cards in a row on a phone", () => {
  test.use(PHONE);

  test("the browser's back closes a card opened right after another one", async ({ page }) => {
    await closeSecondCard(page, () => page.goBack());
    await expect(page.locator(".phone-list")).toBeVisible();
  });

  test("the button closes a card opened right after another one", async ({ page }) => {
    await closeSecondCard(page, () => cardBack(page).tap());
    await expect(page.locator(".phone-list")).toBeVisible();
  });
});
