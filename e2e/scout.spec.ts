import path from "node:path";
import type { Page } from "@playwright/test";
import {
  SYNTHETIC_DB_PATH,
  SYNTHETIC_LOCALE_PATHS,
  SYNTHETIC_SAVE_PATHS,
} from "../scripts/write-synthetic-db.ts";
import {
  cardValue,
  centre,
  expandSections,
  expect,
  expectCount,
  expectNoAxeViolations,
  expectStored,
  headerWidths,
  loadCareer,
  loadDatabase,
  openCardSection,
  openFilterPanel,
  openView,
  pickGame,
  playerCard,
  test,
  openSection,
} from "./support.ts";

test.describe("wide table", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("centres a short number's heading and its values on one axis", async ({ page }) => {
    await loadDatabase(page);
    const label = page.getByRole("columnheader", { name: /^OVR/u }).locator(".sort-label");
    const value = page.getByRole("row").nth(1).locator("td.num .rating").first();
    const [labelX, valueX] = await Promise.all([centre(label), centre(value)]);
    expect(Math.abs(labelX - valueX)).toBeLessThan(1);
  });

  test("shows the ratings without scrolling sideways and marks the filter sections", async ({
    page,
  }) => {
    await loadDatabase(page);
    const panel = await openFilterPanel(page);
    // The feet are basics: shown in the open first section, not under the closed "Sylwetka".
    await expect(panel.getByRole("group", { name: "Lepsza noga" })).toBeVisible();
    await expect(panel.getByRole("group", { name: "Słabsza noga (1–5)" })).toBeVisible();
    const marker = (open: boolean) =>
      panel
        .locator(`.fold > details${open ? "[open]" : ":not([open])"} > summary > .fold-arrow`)
        .first()
        .evaluate((arrow) => getComputedStyle(arrow).transform);
    expect(await marker(false)).toBe("none");
    expect(await marker(true)).not.toBe("none");
    // The marker stays out of what a screen reader reads.
    await expect(
      panel.locator(".fold > details > summary").filter({ hasText: "Podstawowe" }),
    ).toHaveAccessibleName("Podstawowe");
    await panel
      .getByRole("group", { name: "Ocena na pozycji" })
      .getByRole("combobox", { name: "Ocena na pozycji" })
      .selectOption({ label: "Środkowy obrońca (CB)" });
    // The table gets the panel's width back once the panel closes; its columns fit without scrolling.
    await panel.getByRole("button", { name: "Zamknij" }).click();
    const scroll = page.locator(".scroll");
    const rightOf = async (name: RegExp) => {
      const box = await page.getByRole("columnheader", { name }).boundingBox();
      return (box?.x ?? Infinity) + (box?.width ?? 0);
    };
    const edge = async () => {
      const box = await scroll.boundingBox();
      return (box?.x ?? 0) + (box?.width ?? 0);
    };
    expect(await rightOf(/^OVR(,|$)/u)).toBeLessThanOrEqual(await edge());
    expect(await rightOf(/^Różnica CB/u)).toBeLessThanOrEqual(await edge());
  });
});

test.describe("stored state", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("keeps the game database and filters after a reload", async ({ page }) => {
    await loadDatabase(page);
    await openFilterPanel(page);
    await page.getByRole("button", { name: "Bramkarz", exact: true }).click();
    await expectStored(page, "preferences", {
      value: { filters: { lists: { positionGroup: ["goalkeeper"] } } },
    });
    await page.reload();
    // The restore is too fast to catch its skeleton reliably; the stored game opens the list directly.
    await expect(page.getByRole("table")).toBeVisible();
    await openFilterPanel(page);
    await expect(page.getByRole("button", { name: "Bramkarz", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    // The start screen's button counts what the list shows, filters included.
    const listed = (await page.locator(".count").textContent())?.match(/^\d+/u)?.[0];
    await page.getByRole("button", { name: "Pliki" }).click();
    await expect(page.getByText(`Wczytano: ${path.basename(SYNTHETIC_DB_PATH)}`)).toBeVisible();
    await expect(
      page.getByRole("button", { name: `Pokaż zawodników (${String(listed)})` }),
    ).toBeVisible();
  });
});

test.describe("wide screen", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  // Owner, 2026-11-11: the potential is the tool's main use, so the switch recommends itself while off.
  test("recommends itself while off and drops the advice once on", async ({ page }) => {
    await loadDatabase(page);
    await openFilterPanel(page);
    const potential = page.getByRole("checkbox", { name: "Pokaż potencjał" });
    await expect(potential).toHaveAccessibleDescription(/^Zalecane\. Gra nie pokazuje potencjału/u);
    await expectNoAxeViolations(page);
    await potential.check();
    await expect(page.getByText(/^Zalecane\./u)).toHaveCount(0);
    await expect(potential).toHaveAccessibleDescription("");
  });

  test("filters, sorts and opens a player card", async ({ page }) => {
    await loadDatabase(page);
    const table = page.getByRole("table");
    await page.getByRole("columnheader", { name: /^Wiek/u }).getByRole("button").click();
    await expect(page.getByRole("columnheader", { name: /^Wiek/u })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
    await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill("brozek");
    await expectCount(page, "1\u00a0zawodnik");
    const name = table.getByRole("button", { name: "Paweł Brożek" });
    await name.click();
    const card = playerCard(page, "Paweł Brożek");
    await expect(card.getByText("Wisła Kraków")).toBeVisible();
    // A forward, in the game's colour for attackers.
    await expect(card.locator(".position")).toHaveCSS("color", "rgb(153, 0, 0)");
    // Both feet with the basics: the better one and the weaker one's stars.
    await expect(cardValue(card, "Słabsza noga")).toHaveText("3 z 5 gwiazdek");
    // One row per way the game rates a position, with the gain over his OVR (49 as a striker).
    await openCardSection(card, "OVR na pozycjach");
    const row = (label: RegExp) => card.locator(".facts > div").filter({ hasText: label });
    await expect(row(/^Boczny obrońca/u).getByRole("definition")).toHaveText("(+9) 58");
    await expect(row(/^Libero/u).getByRole("definition")).toHaveText("(+8) 57");
    // Gains in colour: green above his OVR, red below, grey at his own position.
    await expect(row(/^Libero/u).locator(".gain")).toHaveCSS("color", "rgb(20, 99, 58)");
    await expect(row(/^Ofensywny/u).locator(".gain")).toHaveCSS("color", "rgb(153, 0, 0)");
    await expect(row(/^Napastnik/u).getByRole("definition")).toHaveText("(0) 49");
    await expect(card.getByText("RB · LB", { exact: true })).toBeHidden();
    const positions = card.getByRole("button", { name: "Pokaż pozycje" });
    await positions.click();
    await expect(positions).toHaveAttribute("aria-expanded", "true");
    await expect(card.getByText("RB · LB", { exact: true })).toBeVisible();
    await expect(card.getByText("SW", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(card).toBeHidden();
    await expect(name).toBeFocused();
    await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill("");
    await expectCount(page, "62\u00a0zawodników");
  });

  // Jan Wolny has no team at all, like the game's legends; fifa.db has no free agents, so without a
  // career the free agents option does not show.
  test("hides players no club can sign", async ({ page }) => {
    await loadDatabase(page);
    await openSection(page, "Klub");
    await expect(page.getByRole("radio", { name: "tylko wolni" })).toHaveCount(0);
    await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill("wolny");
    await expect(page.getByText("Żaden zawodnik nie spełnia filtrów.")).toBeVisible();
  });
});

test.describe("load errors", () => {
  test("explains a wrong game file and keeps the start screen", async ({ page }) => {
    await page.goto("/");
    await pickGame(page, {
      name: "notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("not a game"),
    });
    const alert = page.getByRole("alert");
    await expect(alert).toContainText("To nie jest właściwy plik");
    // Right under the button that picked the file.
    const [button, message] = await Promise.all([
      page.locator("label[for='game-file']").boundingBox(),
      alert.boundingBox(),
    ]);
    const gap = (message?.y ?? 0) - (button?.y ?? 0) - (button?.height ?? 0);
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThan(32);
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("shows the title and a loading note with the skeleton", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "PSP FIFA 10 Scout" })).toBeVisible();
    await expect(page.getByText("Wczytywanie…")).toBeVisible();
    await expect(page.locator(".skeleton").first()).toBeVisible();
  });
});

test.describe("table and dialogs", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  // The table draws only the rows in view, so widths taken from the drawn rows would change on scroll.
  test("keeps the column widths while the list scrolls", async ({ page }) => {
    await loadDatabase(page);
    const widths = async () => headerWidths(page);
    const before = await widths();
    await page.locator(".scroll").evaluate((element) => {
      element.scrollTo(0, element.scrollHeight);
    });
    await expect(page.getByRole("button", { name: "Paweł Brożek" })).toBeInViewport();
    expect(await widths()).toEqual(before);
  });

  test("shows a column for each attribute with a range filter, after OVR", async ({ page }) => {
    await loadDatabase(page);
    const panel = await openFilterPanel(page);
    await panel.getByText("Atrybuty", { exact: true }).click();
    await panel.getByLabel("Dodaj atrybut").selectOption({ label: "Przyspieszenie" });
    await panel.getByRole("group", { name: "Przyspieszenie" }).getByLabel("od").fill("10");
    const headers = page.getByRole("columnheader");
    // The sort mark comes before a number column's heading.
    await expect(headers.nth(3)).toHaveText(/OVR$/u);
    await expect(headers.nth(4)).toHaveText("Przyspieszenie");
    await panel.getByRole("button", { name: "Usuń atrybut: Przyspieszenie" }).click();
    await expect(page.getByRole("columnheader", { name: "Przyspieszenie" })).toHaveCount(0);
  });

  test("keeps the card open on a click outside it and closes it with its button", async ({
    page,
  }) => {
    await loadDatabase(page);
    await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill("messi");
    await page.getByRole("button", { name: "Lionel Messi" }).click();
    const card = playerCard(page, "Lionel Messi");
    await card.getByRole("heading", { name: "Lionel Messi" }).click();
    await expect(card).toBeVisible();
    await page.mouse.click(8, 400);
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: "Zamknij" }).click();
    await expect(card).toHaveCount(0);
  });
});

test.describe("career save", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("shows the loaded career, keeps it after a reload and forgets it on request", async ({
    page,
  }) => {
    await page.goto("/");
    await pickGame(page, SYNTHETIC_DB_PATH);
    await page.getByLabel("Wybierz DATA.BIN i PARAM.SFO").setInputFiles([...SYNTHETIC_SAVE_PATHS]);
    const summary = page.getByText(
      "Kariera: Anna Kariera, Wisła Kraków, ostatni mecz 8 sierpnia 2009",
    );
    await expect(summary).toBeVisible();
    await expectStored(page, "careerSave", { value: expect.anything() });
    await page.reload();
    await expect(page.getByRole("table")).toBeVisible();
    await page.getByRole("button", { name: "Pliki" }).click();
    await expect(summary).toBeVisible();
    await page.getByRole("button", { name: "Usuń zapis kariery" }).click();
    await expect(page.getByText("Usunąć zapis kariery?")).toBeVisible();
    await page.getByRole("button", { name: "Usuń", exact: true }).click();
    await expect(summary).toBeHidden();
    await expectStored(page, "careerSave", { value: null });
    await page.reload();
    await expect(page.getByRole("table")).toBeVisible();
    await page.getByRole("button", { name: "Pliki" }).click();
    await expect(page.getByText(/^Kariera: /u)).toHaveCount(0);
  });

  // Wisła Kraków, the career's club, has Paweł Brożek and 20 of the 60 generated players.
  test("shows only my club or hides it", async ({ page }) => {
    await loadCareer(page);
    await openSection(page, "Klub");
    await expect(page.getByRole("radio", { name: "wszyscy zawodnicy" })).toBeChecked();
    await page.getByRole("radio", { name: "tylko zawodnicy mojego klubu" }).check();
    await expectCount(page, "21 zawodników");
    await page.getByRole("radio", { name: "ukryj zawodników mojego klubu" }).check();
    await expectCount(page, "41 zawodników");
    const mine = page.getByRole("button", { name: "Bez mojego klubu", exact: true });
    await expect(mine).toHaveAttribute("aria-pressed", "true");
    await mine.click();
    await expectCount(page, "62 zawodników");
  });
});

test.describe("game language", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("names countries and leagues in an attached game language and keeps the choice", async ({
    page,
  }) => {
    await loadDatabase(page);
    await page.getByRole("button", { name: "Pliki" }).click();
    const language = page.getByLabel("Nazwy klubów, lig i krajów", { exact: true });
    await expect(language).toHaveValue("");
    await page
      .getByLabel("Albo dołącz plik języka i string.idx")
      .setInputFiles([...SYNTHETIC_LOCALE_PATHS]);
    await expect(language).toHaveValue("pol_pl");
    await page.getByRole("button", { name: /^Pokaż zawodników/u }).click();
    await expect(page.getByRole("table")).toBeVisible();
    await openFilterPanel(page);
    await expect(page.getByRole("button", { name: "BR", exact: true })).toBeVisible();
    await openSection(page, "Klub");
    await expect(page.getByRole("button", { name: "Polska", exact: true })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Liga BBVA (Hiszpania)", exact: true }),
    ).toBeVisible();
    await expectNoAxeViolations(page);
    await expectStored(page, "preferences", { value: { gameLanguage: "pol_pl" } });
    await expectStored(page, "languages", {
      value: { pol_pl: { countries: { 52: "Argentyna" } } },
    });
    await page.reload();
    await openSection(page, "Klub");
    await expect(page.getByRole("button", { name: "Argentyna", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Pliki" }).click();
    await expect(language).toHaveValue("pol_pl");
    await expectNoAxeViolations(page);
    await language.selectOption({ label: "Angielskie z bazy fifa.db" });
    await openView(page, "Zawodnicy");
    await openFilterPanel(page);
    await expect(page.getByRole("button", { name: "GK", exact: true })).toBeVisible();
    await openSection(page, "Klub");
    await expect(page.getByRole("button", { name: "Poland", exact: true })).toBeVisible();
  });

  test("asks for both language files", async ({ page }) => {
    await loadDatabase(page);
    await page.getByRole("button", { name: "Pliki" }).click();
    await page
      .getByLabel("Albo dołącz plik języka i string.idx")
      .setInputFiles(SYNTHETIC_LOCALE_PATHS[0]);
    await expect(page.getByRole("alert")).toContainText("plik .loc i string.idx");
  });
});

/** Phone: scans the open filter dialog, then opens a player card. */
const scanFilterDialog = async (page: Page) => {
  await page.getByRole("button", { name: "Filtry" }).click();
  await expandSections(page);
  await expectNoAxeViolations(page);
  await page.getByRole("button", { name: "Zamknij" }).click();
  await page.getByRole("button", { name: /^Lionel Messi/u }).click();
};

/** Wide screen: scans the filter panel beside the list, then opens a player card. */
const scanFilterPanel = async (page: Page) => {
  await expandSections(page);
  await expectNoAxeViolations(page);
  await page
    .locator("tbody")
    .getByRole("button", { name: /^Lionel Messi/u })
    .click();
};

// Two scans per test: a WebKit axe scan of a whole screen takes 4 to 7 s at 1280 px (measured
// 2026-11-06), so four in one test came close to the 30 s timeout.
for (const colorScheme of ["light", "dark"] as const) {
  for (const { width, scanFilters } of [
    { width: 390, scanFilters: scanFilterDialog },
    { width: 1280, scanFilters: scanFilterPanel },
  ]) {
    test.describe(`axe at ${String(width)} px, ${colorScheme}`, () => {
      test.use({ colorScheme, viewport: { width, height: 844 } });

      test("finds no violations on the start screen and the list", async ({ page }) => {
        await page.goto("/");
        // A stable state: the file inputs are disabled only while the store opens.
        await expect(page.getByLabel("Wybierz obraz ISO lub fifa.db")).toBeEnabled();
        await expectNoAxeViolations(page);
        await loadDatabase(page);
        await expectNoAxeViolations(page);
      });

      test("finds no violations in the open filters and the card", async ({ page }) => {
        await loadDatabase(page);
        await scanFilters(page);
        await expect(playerCard(page)).toBeVisible();
        await expectNoAxeViolations(page);
      });
    });
  }
}
