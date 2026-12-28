import type { Locator, Page } from "@playwright/test";
import { buildFileList, buildParamSfo } from "../src/data/test-support/synthetic-save.ts";
import { SYNTHETIC_SAVE_PATHS } from "../scripts/write-synthetic-db.ts";
import {
  cardValue,
  expect,
  expectCount,
  expectNoAxeViolations,
  expectStored,
  firstCellOf,
  loadCareer,
  openCardSection,
  playerCard,
  readStored,
  cardRating,
  test,
  openSection,
} from "./support.ts";

test.use({ viewport: { width: 1280, height: 800 } });

/** An encrypted save whose DATA.BIN was copied only in part: its length is no whole cipher block. */
const cutSave = () => {
  const params = new Uint8Array(128);
  params[0] = 0x41;
  const paramSfo = buildParamSfo([
    { key: "SAVEDATA_FILE_LIST", value: buildFileList("DATA.BIN", new Uint8Array(16)) },
    { key: "SAVEDATA_PARAMS", value: params },
  ]);
  return [
    { name: "DATA.BIN", mimeType: "application/octet-stream", buffer: Buffer.alloc(100) },
    { name: "PARAM.SFO", mimeType: "application/octet-stream", buffer: Buffer.from(paramSfo) },
  ];
};

/** Whether the store holds a career save, not none and not an erased one. */
const storesCareerSave = async (page: Page): Promise<boolean> => {
  const stored = await page.evaluate(readStored, "careerSave");
  const value: unknown = Reflect.get(Object(stored), "value");
  return value !== null && value !== undefined;
};

test.describe("career", () => {
  test("prices players, sorts and filters by price and estimates the wage", async ({ page }) => {
    await loadCareer(page);
    // The list names the save's currency once, in the heading (the synthetic save: euro).
    const header = page.getByRole("columnheader", { name: /^Cena \(€\)/u });
    await header.getByRole("button").click();
    await expect(header).toHaveAttribute("aria-sort", "descending");
    await page.getByRole("button", { name: "Lionel Messi" }).click();
    const card = playerCard(page, "Lionel Messi");
    await expect(card.getByRole("term").filter({ hasText: /^Cena(?:\?|$)/u })).toBeVisible();
    // The estimate is named once, in the label, so the value is the amount alone.
    await expect(
      card.getByRole("term").filter({ hasText: "Zarobki rynkowe (szacunkowe)" }),
    ).toBeVisible();
    await expect(card.getByText("(szacunek)")).toHaveCount(0);
    await page.keyboard.press("Escape");
    // The user's own player shows the wage stored in his contract, not the market's. Found by name: the
    // list renders only the rows near the screen.
    await page.getByRole("searchbox", { name: "Nazwisko" }).fill("brozek");
    await page.getByRole("button", { name: "Paweł Brożek" }).click();
    const own = playerCard(page, "Paweł Brożek");
    await expect(
      own.getByRole("term").filter({ hasText: /^Zarobki z\skontraktu(?:\?|$)/u }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    // The card must be gone before the search is cleared, or the clearing can be lost (seen in CI).
    await expect(own).toBeHidden();
    await page.getByRole("searchbox", { name: "Nazwisko" }).fill("");
    await expectCount(page, "62 zawodników");
    await openSection(page, "Transfer");
    await page.getByRole("group", { name: "Cena (€)", exact: true }).getByLabel("od").fill("1");
    await page
      .getByRole("group", { name: "Zarobki rynkowe (szacunkowe)" })
      .getByLabel("od")
      .fill("1");
    // A fifth of the generated players' contracts run out in 2009: their price is 0. Gracz Numer 2, on
    // loan, has no price.
    await expectCount(page, "49 zawodników");
  });
});

test.describe("career shortlist", () => {
  // The synthetic career has Messi on the game's shortlist.
  test("marks the players on the game's shortlist, filters by it and says so on the card", async ({
    page,
  }) => {
    await loadCareer(page);
    await expectCount(page, "62 zawodników");
    const messi = page.getByRole("button", { name: "Lionel Messi" });
    await expect(messi).toHaveAccessibleName("Lionel Messi na liście życzeń w grze");
    // Only he carries the mark, left of the face and name, where a cut-off name cannot hide it.
    await expect(page.locator(".mark.wish")).toHaveCount(1);
    await expect(messi.locator(".mark.wish")).toBeVisible();
    const [mark, name] = await Promise.all([
      messi.locator(".mark.wish").boundingBox(),
      messi.locator(".who-name").boundingBox(),
    ]);
    expect((mark?.x ?? Number.POSITIVE_INFINITY) + (mark?.width ?? 0)).toBeLessThanOrEqual(
      name?.x ?? Number.NEGATIVE_INFINITY,
    );
    await page
      .getByRole("group", { name: "Na liście", exact: true })
      .getByRole("radio", { name: "w grze" })
      .check();
    await expectCount(page, "1\u00a0zawodnik");
    await expect(page.getByRole("button", { name: "Usuń filtr: Na liście: w grze" })).toBeVisible();
    await messi.click();
    await expect(
      playerCard(page, "Lionel Messi").getByRole("img", {
        name: "Na twojej liście życzeń w grze",
      }),
    ).toBeVisible();
  });
});

test.describe("career currency", () => {
  // The synthetic save keeps euro; dollars come from the same euro amounts with the game's rate.
  test("prices in the chosen currency, money filters kept", async ({ page }) => {
    await loadCareer(page);
    await openSection(page, "Transfer");
    const euroBound = page.getByRole("group", { name: "Cena (€)", exact: true }).getByLabel("od");
    await euroBound.fill("1000000");
    const listPrice = await (await firstCellOf(page, "Cena")).textContent();
    await page.getByRole("button", { name: "Lionel Messi" }).click();
    const card = playerCard(page, "Lionel Messi");
    const euroPrice = await cardValue(card, "Cena").textContent();
    expect(euroPrice).toMatch(/€$/u);
    await page.keyboard.press("Escape");
    await expect(card).toBeHidden();

    await page.getByRole("button", { name: "Pliki" }).click();
    const select = page.getByLabel("Ceny i zarobki w walucie", { exact: true });
    await expect(select).toHaveValue("");
    // The conversion's details are behind the step's "?".
    const help = page.getByRole("button", { name: "Wyjaśnienie: Ceny i zarobki w walucie" });
    await expect(
      page.locator(`[id="${String(await help.getAttribute("aria-controls"))}"]`),
    ).toHaveText(/^Kwoty są liczone/u);
    await select.selectOption({ label: "Dolar ($)" });
    await expectNoAxeViolations(page);
    await page.getByRole("button", { name: /^Pokaż zawodników/u }).click();

    await expect(page.getByRole("columnheader", { name: /^Cena \(\$\)/u })).toBeVisible();
    // The filter keeps the amount: 1 000 000 € is 1 410 000 $.
    await expect(
      page.getByRole("button", { name: /^Usuń filtr: Cena: od 1\s410\s000$/u }),
    ).toBeVisible();
    await expect(await firstCellOf(page, "Cena")).not.toHaveText(listPrice ?? "");
    await page.getByRole("button", { name: "Lionel Messi" }).click();
    const dollarPrice = cardValue(card, "Cena");
    await expect(dollarPrice).toHaveText(/\$$/u);
    await expect(dollarPrice).not.toHaveText(euroPrice ?? "");
  });
});

test.describe("career club status", () => {
  // Jan Wolny and Tomasz Remis have no team at all, like the game's players linked only to a national
  // team.
  test("keeps the players a career cannot sign, named on their chip", async ({ page }) => {
    await loadCareer(page);
    await openSection(page, "Klub");
    const status = page.getByRole("group", { name: "Zawodnicy", exact: true });
    await expect(status.getByRole("radio", { name: /^dostępni\sw\skarierze$/u })).toBeChecked();
    await status.getByRole("radio", { name: "niedostępni w karierze" }).check();
    await expectCount(page, "2 zawodników");
    await expect(page.getByRole("button", { name: /^Jan Wolny/u })).toBeVisible();
    await page.getByRole("button", { name: "Usuń filtr: Niedostępni w karierze" }).click();
    await expect(status.getByRole("radio", { name: /^dostępni\sw\skarierze$/u })).toBeChecked();
    await expectCount(page, "62 zawodników");
  });
});

test.describe("career ratings", () => {
  test("shows KR with one decimal and filters by it", async ({ page }) => {
    await loadCareer(page);
    await openSection(page, "Sezon");
    const ratingFrom = page.getByRole("group", { name: "KR (forma)" }).getByLabel("od");
    // A dot typed inside the number becomes a comma and the caret stays after it.
    await ratingFrom.pressSequentially("75");
    await ratingFrom.press("ArrowLeft");
    await ratingFrom.pressSequentially(".2");
    await expect(ratingFrom).toHaveValue("7,25");
    await ratingFrom.fill("");
    // A typed dot turns into the Polish decimal comma at once.
    await ratingFrom.pressSequentially("6.5");
    await expect(ratingFrom).toHaveValue("6,5");
    await expectCount(page, "1\u00a0zawodnik");
    await page.getByRole("button", { name: /^Lionel Messi/u }).click();
    const card = playerCard(page, "Lionel Messi");
    await openCardSection(card, "Ten sezon");
    await expect(card.getByRole("definition").filter({ hasText: /^6,9$/u })).toBeVisible();
  });

  // The save keeps league and cup games apart; the card and the filters show both.
  test("shows league and cup games apart and filters by the cup ones", async ({ page }) => {
    await loadCareer(page);
    await openSection(page, "Sezon");
    await page.getByRole("group", { name: "Występy w pucharach" }).getByLabel("od").fill("1");
    await expectCount(page, "1 zawodnik");
    await page.getByRole("button", { name: /^Lionel Messi/u }).click();
    const card = playerCard(page, "Lionel Messi");
    await openCardSection(card, "Ten sezon");
    await expect(cardValue(card, "Występy w lidze")).toHaveText("5");
    await expect(cardValue(card, "Występy w pucharach")).toHaveText("3");
    await expect(cardValue(card, "Gole w pucharach")).toHaveText("1");
    await expect(cardValue(card, "Asysty w pucharach")).toHaveText("1");
    // Clean sheets only for goalkeepers, as the game counts them.
    await expect(card.getByText(/^Czyste konta/u)).toHaveCount(0);
  });
});

test.describe("career goalkeeper and peak ratings", () => {
  test("shows a goalkeeper's clean sheets and filters by them", async ({ page }) => {
    await loadCareer(page);
    await openSection(page, "Sezon");
    await page.getByRole("group", { name: "Czyste konta w lidze" }).getByLabel("od").fill("1");
    await expectCount(page, "1 zawodnik");
    await page.getByRole("button", { name: "Gracz Numer 1", exact: true }).click();
    const card = playerCard(page, "Gracz Numer 1");
    await openCardSection(card, "Ten sezon");
    await expect(cardValue(card, "Czyste konta w lidze")).toHaveText("2");
    await expect(cardValue(card, "Czyste konta w pucharach")).toHaveText("1");
  });

  // The synthetic curves are flat, so the peak stays at today's OVR, below Messi's potential of 95.
  test("projects the peak OVR beside the potential and says when the potential is out of reach", async ({
    page,
  }) => {
    await loadCareer(page);
    await expect(page.getByRole("columnheader", { name: /^Szczyt/u })).toBeHidden();
    await page.getByRole("checkbox", { name: "Pokaż potencjał" }).check();
    await expect(page.getByRole("columnheader", { name: /^Szczyt/u })).toBeVisible();
    await page.getByRole("group", { name: "Szczyt OVR" }).getByLabel("od").fill("1");
    // Flat curves: no one grows past today's OVR.
    const room = page.getByRole("group", { name: "Zapas do szczytu" });
    await room.getByLabel("do", { exact: true }).fill("0");
    await page.getByRole("button", { name: /^Lionel Messi/u }).click();
    const card = playerCard(page, "Lionel Messi");
    await expect(cardRating(card, "Szczyt")).toBeVisible();
    await openCardSection(card, "Profil i cechy");
    await expect(cardValue(card, "Zapas do szczytu")).toHaveText("0");
    // The peak rating, and the verdict on his potential behind the "!" beside it.
    await card.getByRole("button", { name: "Uwaga: Potencjał" }).click();
    await expect(
      card.getByText(/^Potencjału 95\szawodnik według prognozy szczytu nie osiągnie\.$/u),
    ).toBeVisible();
  });
});

test.describe("peak at a chosen position", () => {
  test("ranges and sorts by the peak at a chosen position while potential shows", async ({
    page,
  }) => {
    await loadCareer(page);
    const rating = page.getByRole("group", { name: "Ocena na pozycji" });
    await rating
      .getByRole("combobox", { name: "Ocena na pozycji" })
      .selectOption({ label: "Boczny obrońca (RB/LB)" });
    const peakRange = rating.getByRole("group", { name: "Szczyt RB/LB" });
    const header = page.getByRole("columnheader", { name: /^Szczyt RB\/LB/u });
    await expect(peakRange).toHaveCount(0);
    await expect(header).toHaveCount(0);
    await page.getByRole("checkbox", { name: "Pokaż potencjał" }).check();
    await header.getByRole("button").click();
    await expect(header).toHaveAttribute("aria-sort", "descending");
    await peakRange.getByLabel("od").fill("99");
    await expect(page.getByText("Żaden zawodnik nie spełnia filtrów.")).toBeVisible();
    await expect(page.getByText(/RB\/LB, szczyt od\s99/u).first()).toBeVisible();
    // Hiding potential drops the peak's range and sort, and keeps the position.
    await page.getByRole("checkbox", { name: "Pokaż potencjał" }).uncheck();
    await expect(peakRange).toHaveCount(0);
    await expect(page.getByText("Żaden zawodnik nie spełnia filtrów.")).toHaveCount(0);
    await expect(page.getByRole("columnheader", { name: /^OVR RB\/LB/u })).toBeVisible();
  });
});

test.describe("bad career save", () => {
  test("explains a missing or damaged save and keeps the career loaded and stored before", async ({
    page,
  }) => {
    await loadCareer(page);
    await expect.poll(async () => storesCareerSave(page)).toBe(true);
    await page.getByRole("button", { name: "Pliki" }).click();
    const summary = page.getByText(/^Kariera: Anna Kariera/u);
    await expect(summary).toBeVisible();
    const saveInput = page.getByLabel("Wybierz DATA.BIN i PARAM.SFO");
    const alert = page.getByRole("alert");
    await saveInput.setInputFiles(SYNTHETIC_SAVE_PATHS[0]);
    await expect(alert).toContainText("Wybierz oba pliki naraz");
    await saveInput.setInputFiles(cutSave());
    await expect(alert).toContainText("Plik jest uszkodzony albo niepełny");
    // The career loaded before stays, and the list opens with every player and the career's prices.
    await expect(summary).toBeVisible();
    await page.getByRole("button", { name: "Pokaż zawodników (62)" }).click();
    await expectCount(page, "62 zawodników");
    await expect(page.getByRole("columnheader", { name: /^Cena \(€\)/u })).toBeVisible();
    // A filter stored after the bad pick: the store has also taken whatever the bad pick wrote.
    await page.getByRole("checkbox", { name: "Bramkarz" }).check();
    await expectStored(page, "preferences", {
      value: { filters: { lists: { positionGroup: ["goalkeeper"] } } },
    });
    expect(await storesCareerSave(page)).toBe(true);
    await page.reload();
    await expect(page.getByRole("table")).toBeVisible();
    await page.getByRole("button", { name: "Pliki" }).click();
    await expect(summary).toBeVisible();
  });
});

/** A mark's colour as drawn. */
const colourOf = (mark: Locator) => mark.evaluate((element) => getComputedStyle(element).color);

/** The fill of the mark's icon as drawn. */
const fillOf = (mark: Locator) =>
  mark.locator("path").evaluate((path) => getComputedStyle(path).fill);

test.describe("marks on the card and the list", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  // The verdict on the potential waits behind a reddish "!" before the value.
  test("keeps the potential's verdict behind its warning", async ({ page }) => {
    await loadCareer(page);
    await page.getByRole("checkbox", { name: "Pokaż potencjał" }).check();
    await page.getByRole("button", { name: /^Lionel Messi/u }).click();
    const card = playerCard(page, "Lionel Messi");
    const verdict = card.getByText(
      /^Potencjału 95\szawodnik według prognozy szczytu nie osiągnie\.$/u,
    );
    const warning = card.getByRole("button", { name: "Uwaga: Potencjał" });
    await expect(verdict).toBeHidden();
    await expect(warning).toHaveText("!");
    expect(await colourOf(warning)).not.toBe(await colourOf(card.getByRole("term").first()));
    await warning.click();
    await expect(verdict).toBeVisible();
    await expectNoAxeViolations(page);
    await page.keyboard.press("Escape");
    await expect(verdict).toBeHidden();
    await expect(warning).toBeFocused();
  });

  // Messi is on the game's shortlist; added to the own list he carries both stars, each named.
  test("stars a player on the own list apart from the game's shortlist", async ({ page }) => {
    await loadCareer(page);
    const messi = page.getByRole("button", { name: /^Lionel Messi/u });
    await messi.click();
    const card = playerCard(page, "Lionel Messi");
    await expect(card.getByRole("img", { name: "Na twojej liście w narzędziu" })).toHaveCount(0);
    await card.getByRole("button", { name: "Dodaj do listy" }).click();
    await expect(card.getByRole("img", { name: "Na twojej liście w narzędziu" })).toBeVisible();
    await expect(card.getByRole("button", { name: "Na twojej liście" })).toBeVisible();
    await expectNoAxeViolations(page);
    await page.keyboard.press("Escape");
    await expect(messi).toHaveAccessibleName(
      "Lionel Messi na liście życzeń w grze, na twojej liście w narzędziu",
    );
    await expect(messi.locator(".mark.wish")).toBeVisible();
    await expect(messi.locator(".mark.star")).toBeVisible();
    // One above the other: the own list's star over the game's shortlist.
    const [star, wish] = await Promise.all([
      messi.locator(".mark.star").boundingBox(),
      messi.locator(".mark.wish").boundingBox(),
    ]);
    expect((star?.y ?? Number.POSITIVE_INFINITY) + (star?.height ?? 0)).toBeLessThanOrEqual(
      wish?.y ?? Number.NEGATIVE_INFINITY,
    );
    const [game, own] = [messi.locator(".mark.wish"), messi.locator(".mark.star")];
    expect(await colourOf(own)).not.toBe(await colourOf(game));
    // The marks' icons carry those colours too: a filled accent star and a game pad in the wish colour.
    expect(await fillOf(own)).toBe("rgb(20, 99, 58)");
    expect(await fillOf(game)).toBe("rgb(107, 47, 160)");
    await expectNoAxeViolations(page);
  });
});

test.describe("bounds of the range fields", () => {
  // KR runs from 1,0 to 10,0 and an attribute from 1 to 99: a bound past them moves onto them once the
  // field is left, not while it is typed.
  test("keeps KR and an attribute within the game's scales", async ({ page }) => {
    await loadCareer(page);
    await openSection(page, "Sezon");
    const rating = page.getByRole("group", { name: "KR (forma)" });
    const to = rating.getByLabel("do");
    await to.pressSequentially("12");
    await expect(to).toHaveValue("12");
    await rating.getByLabel("od").focus();
    await expect(to).toHaveValue("10");

    await page.getByText("Atrybuty", { exact: true }).click();
    await page.getByLabel("Dodaj atrybut").selectOption({ label: "Drybling" });
    const from = page.getByRole("group", { name: "Drybling" }).getByLabel("od");
    await expect(from).toHaveAttribute("min", "1");
    await expect(from).toHaveAttribute("max", "99");
    await from.fill("0");
    await from.blur();
    await expect(from).toHaveValue("1");
  });
});

test.describe("career values on the card", () => {
  // Owner, 2026-11-11: one count over the league and the cups, on the card and in the filters.
  test("adds the league and the cups into a total and filters by it", async ({ page }) => {
    await loadCareer(page);
    await openSection(page, "Sezon");
    await page.getByRole("group", { name: "Występy ogółem" }).getByLabel("od").fill("8");
    await expectCount(page, "1\u00a0zawodnik");
    await page.getByRole("button", { name: /^Lionel Messi/u }).click();
    const card = playerCard(page, "Lionel Messi");
    await openCardSection(card, "Ten sezon");
    await expect(cardValue(card, "Występy ogółem")).toHaveText("8");
    await expect(cardValue(card, "Gole ogółem")).toHaveText("4");
  });

  // Owner, 2026-11-10: the years left as the game counts them (end year minus the season's start
  // year), shown and ranged from and to.
  test("shows the years left on the contract and filters by them", async ({ page }) => {
    await loadCareer(page);
    await page.getByRole("searchbox", { name: "Nazwisko" }).fill("messi");
    await openSection(page, "Transfer");
    const years = page.getByRole("group", { name: "Lata kontraktu" });
    await years.getByLabel("od").fill("5");
    await years.getByLabel("do").fill("5");
    await expectCount(page, "1\u00a0zawodnik");
    await years.getByLabel("od").fill("6");
    await expectCount(page, "0 zawodników");
    await years.getByLabel("od").fill("5");
    await page.getByRole("button", { name: /^Lionel Messi/u }).click();
    const card = playerCard(page, "Lionel Messi");
    await expect(cardValue(card, "Kontrakt do")).toHaveText("2014");
    await expect(cardValue(card, "Lata kontraktu")).toHaveText("5");
  });

  // Owner, 2026-11-09: a checkbox in "OVR na pozycjach" that shows the projected peak at each choice.
  test("shows the peak beside each position rating while potential shows", async ({ page }) => {
    await loadCareer(page);
    const open = async () => {
      await page.getByRole("searchbox", { name: "Nazwisko" }).fill("brozek");
      await page.getByRole("button", { name: /^Paweł Brożek/u }).click();
      return playerCard(page, "Paweł Brożek");
    };
    let card = await open();
    await expect(card.getByRole("checkbox", { name: "Pokaż szczyt OVR" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(card).toBeHidden();
    await page.getByRole("checkbox", { name: "Pokaż potencjał" }).check();
    card = await open();
    await openCardSection(card, "OVR na pozycjach");
    const row = (label: RegExp) => card.locator(".facts > div").filter({ hasText: label });
    await expect(row(/^Napastnik/u).getByText(/szczyt/u)).toHaveCount(0);
    await card.getByRole("checkbox", { name: "Pokaż szczyt OVR" }).check();
    // Two positions, two peaks: each row takes its own.
    await expect(row(/^Napastnik/u).getByRole("definition")).toHaveText(/ · szczyt 49$/u);
    await expect(row(/^Środkowy obrońca/u).getByRole("definition")).toHaveText(/ · szczyt 61$/u);
  });
});
