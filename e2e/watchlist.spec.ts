import type { Page } from "@playwright/test";
import {
  enlargeText,
  expect,
  expectCount,
  expectNoAxeViolations,
  expectNoHorizontalOverflow,
  expectStored,
  expectStoredSearchCleared,
  loadCareer,
  loadDatabase,
  openFilterPanel,
  PHONE,
  openStoredView,
  openView,
  playerCard,
  readStored,
  showPotential,
  test,
  viewRegion,
  writeStored,
} from "./support.ts";

/** Finds the one player and opens his card. */
const openBrozek = async (page: Page) => {
  await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill("brozek");
  await page.getByRole("button", { name: /^Paweł Brożek/u }).click();
  return playerCard(page, "Paweł Brożek");
};

/** Chooses an option of the list field. */
const onList = async (page: Page, option: string) => {
  await openFilterPanel(page);
  await page
    .getByRole("group", { name: "Na liście", exact: true })
    .getByRole("radio", { name: option })
    .check();
};

test.describe("own watchlist", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  // The list has no limit of 20 and no link to the game's wish list: it stays in the browser, comes back
  // after a reload and filters the list.
  test("keeps a player across a reload and filters by it", async ({ page }) => {
    await loadDatabase(page);
    const card = await openBrozek(page);
    await card.getByRole("button", { name: "Dodaj do listy" }).click();
    await expect(card.getByRole("button", { name: "Na twojej liście" })).toBeVisible();
    await expectNoAxeViolations(page);
    // Not a reload before the write commits, which would restore the previous list.
    await expectStored(page, "watchlist", { schemaVersion: 2, value: [{}] });
    await page.keyboard.press("Escape");
    await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill("");
    await expectStoredSearchCleared(page);
    await page.reload();
    await expectCount(page, "62 zawodników");

    await onList(page, "w narzędziu");
    await expectCount(page, "1 zawodnik");
    await expect(
      page.getByRole("button", { name: "Usuń filtr: Na liście: w narzędziu" }),
    ).toBeVisible();
    // The own list's star before his name, named for screen readers.
    await expect(page.getByRole("button", { name: /^Paweł Brożek/u })).toHaveAccessibleName(
      "Paweł Brożek na twojej liście w narzędziu",
    );
    await expect(page.locator(".mark.star")).toHaveCount(1);
    // Without a career there is no game shortlist to choose.
    await expect(page.getByRole("radio", { name: "w grze" })).toHaveCount(0);
  });
});

test.describe("own watchlist, its star", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  // The rating's outlined stars once shared its class and left it almost blank.
  test("is filled before the player's name in the list", async ({ page }) => {
    await loadDatabase(page);
    const card = await openBrozek(page);
    await card.getByRole("button", { name: "Dodaj do listy" }).click();
    await page.keyboard.press("Escape");
    const star = page.locator(".mark.star path");
    const accent = await page.evaluate(() => {
      const probe = document.createElement("i");
      probe.style.color = "var(--color-accent)";
      document.body.append(probe);
      const { color } = getComputedStyle(probe);
      probe.remove();
      return color;
    });
    await expect(star).toHaveCSS("fill", accent);
  });
});

test.describe("own watchlist, focus and store", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  // With the own list filter set, a removed player leaves the list: the focus goes to the results.
  test("returns the focus to the results when the card's player left the list", async ({
    page,
  }) => {
    await loadDatabase(page);
    const card = await openBrozek(page);
    await card.getByRole("button", { name: "Dodaj do listy" }).click();
    await page.keyboard.press("Escape");
    await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill("");
    await onList(page, "w narzędziu");
    await expectCount(page, "1 zawodnik");
    await page.getByRole("button", { name: /^Paweł Brożek/u }).click();
    await card.getByRole("button", { name: "Na twojej liście" }).click();
    await page.keyboard.press("Escape");
    await expectCount(page, "0 zawodników");
    await expect(page.locator("#results-title")).toBeFocused();
    await onList(page, "na żadnej");
    await expectCount(page, "62 zawodników");
  });

  // A record the app cannot read (here: of a later version) is not replaced by an empty list at the start.
  test("leaves an unreadable stored list alone until the user changes it", async ({ page }) => {
    await loadDatabase(page);
    const foreign = {
      schemaVersion: 3,
      value: [{ playerId: 1, addedAt: "2026-11-05T10:00:00.000Z" }],
    };
    await page.evaluate(writeStored, ["watchlist", foreign] as const);
    await page.reload();
    await expectCount(page, "62 zawodników");
    // The preferences are stored after the start; a write of the list would be stored before them.
    const panel = await openFilterPanel(page);
    await panel.getByRole("button", { name: "Bramkarz", exact: true }).click();
    await expectStored(page, "preferences", {
      value: { filters: { lists: { positionGroup: ["goalkeeper"] } } },
    });
    expect(await page.evaluate(readStored, "watchlist")).toEqual(foreign);
  });
});

test.describe("own watchlist in the table", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  // The name column makes room for the own list's star too, so the longest name is not cut off by it.
  test("keeps the longest name whole beside the own list's star", async ({ page }) => {
    await loadDatabase(page);
    await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill("bardzo");
    const name = page.getByRole("button", { name: /Bardzo-Długie/u });
    await name.click();
    await page.getByRole("button", { name: "Dodaj do listy" }).click();
    await page.keyboard.press("Escape");
    await expect(name.locator(".mark.star")).toBeVisible();
    const overflow = await name.evaluate((element) => element.scrollWidth - element.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

/** Where a wish list row has the name, the labels and the values, and the row's right edge. */
const rowPlaces = (row: Element) => {
  const placesOf = (selector: string) =>
    [...row.querySelectorAll(selector)].map((part) => {
      const { left, right, top, bottom } = part.getBoundingClientRect();
      return { left, right, top, bottom };
    });
  return {
    right: row.getBoundingClientRect().right,
    main: placesOf(".item-main"),
    labels: placesOf(".card-line-label"),
    values: placesOf(".rating"),
  };
};

/** Opens the wish list view from the navigation. */
const openWishLists = async (page: Page) => {
  await openView(page, "Lista życzeń");
  return viewRegion(page, "Lista życzeń");
};

test.describe("wish list view", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  // Without a career save only the own list is known, so the view has no switch.
  test("lists the own list and opens a player's card from it", async ({ page }) => {
    await loadDatabase(page);
    let lists = await openWishLists(page);
    await expect(lists).toContainText("Twoja lista w narzędziu jest pusta.");
    await expect(lists.getByRole("radio")).toHaveCount(0);
    await expect(lists.getByRole("group", { name: "Pokaż listę" })).toHaveCount(0);
    await openView(page, "Zawodnicy");
    const card = await openBrozek(page);
    await card.getByRole("button", { name: "Dodaj do listy" }).click();
    await page.keyboard.press("Escape");

    lists = await openWishLists(page);
    const row = lists.getByRole("listitem");
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("Paweł Brożek");
    await expect(row.locator(".face")).toHaveCount(1);
    await expect(row.locator(".position")).toHaveText(/\S+/u);
    await expect(row).toContainText("26 lat");
    await expect(row).toContainText("Wisła Kraków");
    await expect(row.locator(".rating")).toHaveCount(1);
    await expect(row.locator(".rating")).toHaveText(/^\d+$/u);
    // His row only opens the card, where he is taken off the list.
    await expect(row.getByRole("button")).toHaveCount(1);
    await expectNoAxeViolations(page);

    const opener = lists.getByRole("button", { name: "Paweł Brożek", exact: true });
    await opener.click();
    const dialog = playerCard(page, "Paweł Brożek");
    await expect(dialog).toBeVisible();
    await expect(row).toHaveClass(/item-open/u);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
    await expect(row).not.toHaveClass(/item-open/u);
  });
});

test.describe("wish list view, taking players off", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  // Taking the last player off the list on his card leaves the empty view, with the focus on its heading.
  test("empties when its last player is taken off the list on his card", async ({ page }) => {
    await loadDatabase(page);
    const card = await openBrozek(page);
    await card.getByRole("button", { name: "Dodaj do listy" }).click();
    await page.keyboard.press("Escape");
    const lists = await openWishLists(page);
    await lists.getByRole("button", { name: "Paweł Brożek", exact: true }).click();
    await card.getByRole("button", { name: "Na twojej liście" }).click();
    await expect(lists.getByRole("listitem")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(lists.getByRole("heading", { name: "Lista życzeń" })).toBeFocused();
    const empty = lists.getByText("Twoja lista w narzędziu jest pusta");
    await expect(empty).toBeVisible();
    await expectStored(page, "watchlist", { schemaVersion: 2, value: [] });
  });
});

test.describe("wish list view on a phone", () => {
  test.use(PHONE);

  // The synthetic career has Messi on the game's shortlist and nobody on the own list.
  test("switches to the game's shortlist with a career", async ({ page }) => {
    await loadCareer(page);
    const lists = await openWishLists(page);
    const tool = lists.getByRole("button", { name: "w narzędziu" });
    const game = lists.getByRole("button", { name: "w grze" });
    await expect(tool).toHaveAttribute("aria-pressed", "true");
    await expect(game).toHaveAttribute("aria-pressed", "false");
    await expect(lists).toContainText("Twoja lista w narzędziu jest pusta.");
    await game.click();
    await expect(game).toHaveAttribute("aria-pressed", "true");
    await expect(tool).toHaveAttribute("aria-pressed", "false");
    const row = lists.getByRole("listitem");
    await expect(row).toHaveCount(1);
    await expect(row.getByRole("button", { name: "Lionel Messi" })).toBeVisible();
    await expect(row.locator(".face")).toHaveCount(1);
    await expect(row.locator(".position")).toHaveText(/\S+/u);
    await expect(row.locator(".rating")).toHaveCount(1);
    await expectNoHorizontalOverflow(page);
    await expectNoAxeViolations(page);
  });

  // Messi's peak in the synthetic career equals his OVR; the row shows both, each under its label.
  test("shows the peak under the OVR, or beside it on a wide screen, when the potential is shown", async ({
    page,
  }) => {
    await loadCareer(page);
    await showPotential(page);
    const lists = await openWishLists(page);
    await lists.getByRole("button", { name: "w grze" }).click();
    const row = lists.getByRole("listitem");
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("Lionel Messi");
    await expect(row.locator(".rating")).toHaveCount(2);
    const phone = await row.evaluate(rowPlaces);
    expect(phone.values[1]?.top).toBeGreaterThan(phone.values[0]?.bottom ?? Infinity);
    expect(phone.labels[1]?.bottom).toBeLessThanOrEqual(phone.values[1]?.top ?? 0);
    await page.setViewportSize({ width: 1280, height: 800 });
    const wide = await row.evaluate(rowPlaces);
    expect(wide.values[1]?.top).toBe(wide.values[0]?.top);
    expect(wide.values[1]?.left).toBeGreaterThan(wide.values[0]?.right ?? Infinity);
    await page.setViewportSize({ width: 320, height: 844 });
    await expectNoHorizontalOverflow(page);
    await expectNoAxeViolations(page);
  });

  test("fits a long player name and his row at 320 px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 844 });
    const lists = await openStoredView(page, "Lista życzeń", "watchlist", {
      schemaVersion: 2,
      value: [{ playerId: 1008, addedAt: "2026-11-05T10:00:00.000Z" }],
    });
    const row = lists.getByRole("listitem");
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("Bardzo-Długie-Nazwisko-Testowe");
    await expect(row.locator(".rating")).toHaveCount(1);
    await expectNoHorizontalOverflow(page);
    await expectNoAxeViolations(page);
  });
});

test.describe("wish list view on a phone, a player of another database", () => {
  test.use(PHONE);

  // A player of another database has no card to open, so his row keeps a remove button.
  test("removes a player the database lacks and moves the focus to the empty view", async ({
    page,
  }) => {
    const lists = await openStoredView(page, "Lista życzeń", "watchlist", {
      schemaVersion: 2,
      value: [{ playerId: 999_999, addedAt: "2026-11-05T10:00:00.000Z" }],
    });
    await lists.getByRole("button", { name: /^Usuń z twojej listy: /u }).click();
    await expect(lists.getByRole("listitem")).toHaveCount(0);
    await expect(lists.getByText("Twoja lista w narzędziu jest pusta")).toBeFocused();
    await expectStored(page, "watchlist", { schemaVersion: 2, value: [] });
  });
});

test.describe("wish list view on a phone, enlarged text", () => {
  test.use(PHONE);

  // With no room beside the name the values go under it instead of over it.
  test("keeps the values off the name and inside the row", async ({ page }) => {
    await page.addInitScript(enlargeText);
    await loadCareer(page);
    await showPotential(page);
    const lists = await openWishLists(page);
    await lists.getByRole("button", { name: "w grze" }).click();
    await page.setViewportSize({ width: 320, height: 844 });
    const { right, main, values } = await lists.getByRole("listitem").evaluate(rowPlaces);
    expect(values).toHaveLength(2);
    expect(values[0]?.top).toBeGreaterThanOrEqual(main[0]?.bottom ?? Infinity);
    expect(values[1]?.right).toBeLessThanOrEqual(right);
  });
});
