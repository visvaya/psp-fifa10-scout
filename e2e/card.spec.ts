import type { Locator, Page } from "@playwright/test";
import {
  cardValue,
  expect,
  expectCount,
  expectNoAxeViolations,
  expectNoHorizontalOverflow,
  expandSections,
  loadCareer,
  loadDatabase,
  openCardSection,
  openSection,
  PHONE,
  playerCard,
  test,
  WIDE,
} from "./support.ts";

test.describe("player card", () => {
  test.use(WIDE);

  // Every value one can filter by also shows on the card.
  test("shows the profile values the filters offer", async ({ page }) => {
    await loadDatabase(page);
    await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill("brozek");
    await expectCount(page, "1 zawodnik");
    await page.getByRole("button", { name: "Paweł Brożek" }).click();
    const card = playerCard(page, "Paweł Brożek");
    await openCardSection(card, "Profil i cechy");
    await expect(cardValue(card, "Reputacja międzynarodowa")).toHaveText(/1 z 5 gwiazdek$/u);
    await expect(cardValue(card, "Szybkość nauki")).toHaveText(/3 z 5 gwiazdek$/u);
    // Full and empty stars: 3 of 5 for learning.
    await expect(
      card
        .locator(".facts > div")
        .filter({ hasText: /^Szybkość nauki/u })
        .locator(".stars > *"),
    ).toHaveClass([/star-full/u, /star-full/u, /star-full/u, /star-empty/u, /star-empty/u]);
    await expect(cardValue(card, "Wiek zakończenia kariery")).toHaveText("35 lat");
    await expect(cardValue(card, "Kończy karierę po sezonie")).toHaveText("nie");
    await expect(cardValue(card, "Typ budowy")).toHaveText("typ 2");
    await expect(cardValue(card, "Typ rozwoju")).toHaveText("wczesny");
    await expect(cardValue(card, "Styl rozwoju")).toHaveText("dobry");
    await expect(cardValue(card, "Siła klubu")).toHaveText("66");
    await expect(cardValue(card, "Reprezentant kraju")).toHaveText("nie");
    await expect(cardValue(card, "Cechy")).toHaveText("brak");
    await page.keyboard.press("Escape");
    await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill("messi");
    await page.getByRole("button", { name: /^Lionel Messi/u }).click();
    const messi = playerCard(page, "Lionel Messi");
    await openCardSection(messi, "Profil i cechy");
    await expect(cardValue(messi, "Cechy")).toHaveText("Drybler techniczny");
  });

  // The save keeps no contract for a loaned player: a dash for the contract, price and wage, and both
  // clubs side by side.
  test("shows a loaned player's two clubs together and no contract", async ({ page }) => {
    await loadCareer(page);
    await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill("gracz numer 2");
    await page.getByRole("button", { name: /^Gracz Numer 2\b/u }).click();
    const card = playerCard(page, "Gracz Numer 2");
    // The club and the parent club stand in the card's header, one line each.
    await expect(card.getByText("Wisła Kraków (wypożyczenie do końca sezonu)")).toBeVisible();
    await expect(card.getByText("Wypożyczony z")).toBeVisible();
    await expect(card.getByText("FC Barcelona")).toBeVisible();
    // The dash, then its name for screen readers.
    await Promise.all(
      ["Kontrakt do", "Cena", "Zarobki rynkowe (szacunkowe)"].map((label) =>
        expect(cardValue(card, label)).toHaveText("–brak danych"),
      ),
    );
    await openCardSection(card, "Profil i cechy");
    await expect(cardValue(card, "Siła klubu")).toHaveText("66");
    await expect(cardValue(card, "Siła klubu macierzystego")).toHaveText("84");
    // Once back at his parent club: the renewal's draw and the prices it can give (owner, 2026-11-10).
    await expect(cardValue(card, "Kontrakt po powrocie")).toHaveText(
      /^od\s1\sdo\s5\slat,\slosowo$/u,
    );
    await expect(cardValue(card, "Cena po powrocie (prognoza)")).toHaveText(/€$/u);
  });
});

test.describe("player card in forced colours", () => {
  test.use(WIDE);

  // Forced colours drop the stars' fill: the value shows as text instead.
  test("shows star values as text in forced colours", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await loadDatabase(page);
    await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill("brozek");
    await page.getByRole("button", { name: "Paweł Brożek" }).click();
    const card = playerCard(page, "Paweł Brożek");
    await expect(card.locator(".stars").first()).toBeHidden();
    await expect(card.getByText("3 z 5 gwiazdek").first()).toBeVisible();
  });
});

test("keeps the focus moved out of a closing card", async ({ page }) => {
  // Closing a card the keyboard has already left keeps the focus in the field the user moved it to.
  await loadDatabase(page);
  const search = page.getByRole("searchbox", { name: "Szukaj zawodnika" });
  await search.fill("brozek");
  await page.getByRole("button", { name: "Paweł Brożek" }).click();
  const card = playerCard(page, "Paweł Brożek");
  await expect(card).toBeVisible();
  await search.focus();
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
  await expect(search).toBeFocused();
});

test.describe("club stars and prestige", () => {
  // The club's stars come from its squad by the game's rule; the synthetic squads rate half a star.
  test("shows the club's stars and prestige under its rating and filters by the stars", async ({
    page,
  }) => {
    await loadDatabase(page);
    await expandSections(page);
    await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill("brozek");
    await page.getByRole("button", { name: "Paweł Brożek" }).click();
    const card = playerCard(page, "Paweł Brożek");
    await openCardSection(card, "Profil i cechy");
    const profile = card.locator(".fold").filter({ hasText: "Profil i cechy" });
    const terms = await profile.locator(".facts > div > dt").allInnerTexts();
    const rating = terms.findIndex((term) => term.startsWith("Siła klubu"));
    expect(terms.slice(rating + 1, rating + 4).map((term) => term.split("?")[0]?.trim())).toEqual([
      "Gwiazdki klubu",
      "Prestiż ligi",
      "Prestiż klubu",
    ]);
    await expect(cardValue(card, "Gwiazdki klubu")).toHaveText(/0,5 z 5 gwiazdek$/u);
    await expect(
      profile
        .locator(".facts > div")
        .filter({ hasText: /^Gwiazdki klubu/u })
        .locator(".stars > *"),
    ).toHaveClass([/star-half/u, /star-empty/u, /star-empty/u, /star-empty/u, /star-empty/u]);
    await expect(cardValue(card, "Prestiż ligi")).toHaveText("5");
    await expect(cardValue(card, "Prestiż klubu")).toHaveText("6");
    await expectNoAxeViolations(page);
    await page.keyboard.press("Escape");
    await openSection(page, "Klub");
    const stars = page.getByRole("group", { name: "Gwiazdki klubu", exact: true });
    await stars.getByLabel("od").fill("0,5");
    await expectCount(page, "1 zawodnik");
    // Jan Wolny has no club, so no stars to pass the filter.
    await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill("wolny");
    await expect(page.getByRole("button", { name: /^Jan Wolny/u })).toHaveCount(0);
    await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill("brozek");
    await stars.getByLabel("od").fill("1");
    await expect(page.getByRole("button", { name: "Paweł Brożek" })).toHaveCount(0);
  });
});

/** A value as shown: its text without a closed "!" panel's note, which toHaveText would read. */
const shown = (value: Locator) => () => value.innerText();

/** Opens Lionel Messi's card with its offer section, by the click or the tap of the view. */
const openMessiOffer = async (page: Page, tap = false) => {
  await loadCareer(page);
  const button = page.getByRole("button", { name: /^Lionel Messi/u });
  if (tap) await button.tap();
  else await button.click();
  const card = playerCard(page, "Lionel Messi");
  await openCardSection(card, "Warunki oferty");
  return card;
};

test.describe("offer on the card", () => {
  test.use(WIDE);

  // The synthetic manager has no prestige or upgrades: an unlisted player costs 1.5 times his value,
  // exactly the offer form's limit. The user's own player gets no offer.
  test("shows what an offer needs for another club's player only", async ({ page }) => {
    const card = await openMessiOffer(page);
    await expect(cardValue(card, "Klub przyjmie od")).toHaveText("22 500 000 €");
    await expect(cardValue(card, "Zawodnik podpisze od")).toContainText("kontrakt 4 lata");
    // The fee stays within the form's limit, the wage goes over it: a "!" before the wage only.
    await expect(card.getByRole("button", { name: "Uwaga: Klub przyjmie od" })).toHaveCount(0);
    await expect(card.getByRole("button", { name: "Uwaga: Zawodnik podpisze od" })).toHaveCount(1);
    // Barcelona has 21 players and enough wide midfielders to sell him.
    await openCardSection(card, "Ten sezon");
    await expect(cardValue(card, "Klub może go sprzedać")).toHaveText("tak");
    await expect(card.getByText(/^Klub odmówi sprzedaży/u)).toBeHidden();
    await page.keyboard.press("Escape");
    // Łódzki KS has two centre-backs, one short of its league's minimum, and his contract runs on.
    await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill("numer 18");
    await page.getByRole("button", { name: /^Gracz Numer 18/u }).click();
    const refused = playerCard(page, "Gracz Numer 18");
    await openCardSection(refused, "Warunki oferty");
    await openCardSection(refused, "Ten sezon");
    await expect(cardValue(refused, "Klub może go sprzedać")).toHaveText("nie");
    await expect(
      refused.getByText(/^Klub odmówi sprzedaży.*ma za mało zawodników w\sgrupie pozycji/u),
    ).toBeVisible();
    await expect(cardValue(refused, "Na liście do wypożyczenia")).toHaveText("tak");
    await expect(cardValue(refused, "Na liście transferowej")).toHaveText("nie");
    await page.keyboard.press("Escape");
    await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill("brozek");
    await page.getByRole("button", { name: "Paweł Brożek" }).click();
    const own = playerCard(page, "Paweł Brożek");
    await expect(own.getByText("Warunki oferty", { exact: true })).toBeHidden();
    // No season row in the save: no rows of "brak" for it.
    await openCardSection(own, "Ten sezon");
    await expect(cardValue(own, "KR (forma)")).toHaveCount(0);
    await expect(cardValue(own, "Na liście transferowej")).toHaveText("nie");
  });
});

test.describe("offer recalculation on the card", () => {
  test.use(WIDE);

  // Each choice moves the player's points, so the least wage changes at once; a new card starts over.
  test("recalculates the result for a double offer, a bonus and a contract length", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE.viewport);
    const card = await openMessiOffer(page);
    const wage = cardValue(card, "Zawodnik podpisze od");
    const first = await wage.innerText();
    await expect(wage).toContainText("kontrakt 4 lata");
    const length = card.getByLabel("Długość kontraktu");
    await expect(length.locator("option:checked")).toHaveText(/^4\slata,\style\schce\szawodnik$/u);
    await expect(card.getByText(/kosztuje\s2\sz/u)).toBeHidden();

    await card.getByRole("checkbox", { name: "Podwójna oferta" }).check();
    await expect.poll(shown(wage)).not.toBe(first);
    await card.getByRole("checkbox", { name: "Podwójna oferta" }).uncheck();
    await expect.poll(shown(wage)).toBe(first);

    await card.getByLabel("Premia za bramkę lub czyste konto").selectOption("15");
    await expect.poll(shown(wage)).not.toBe(first);
    await expect(cardValue(card, "Premia")).toBeVisible();
    await length.selectOption("1");
    await expect(wage).toContainText("kontrakt 1 rok");

    await expectNoHorizontalOverflow(page);
    await expectNoAxeViolations(page);

    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /^Lionel Messi/u }).click();
    const again = playerCard(page, "Lionel Messi");
    await openCardSection(again, "Warunki oferty");
    await expect.poll(shown(cardValue(again, "Zawodnik podpisze od"))).toBe(first);
  });
});

test.describe("offer explanations", () => {
  test.use(PHONE);

  // What the section shows and what a double offer costs, behind a "?" each rather than in sight.
  test("explains the offer beside its heading and the double offer after it", async ({ page }) => {
    const card = await openMessiOffer(page, true);
    const [note, cost] = [
      card.getByText(/^Z\skodu gry: najniższa kwota/u),
      card.getByText(/kosztuje\s2\sz/u),
    ];
    await expect(note).toBeHidden();
    await card.getByRole("button", { name: "Wyjaśnienie: Warunki oferty" }).tap();
    await expect(note).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(cost).toBeHidden();
    await card.getByRole("button", { name: "Wyjaśnienie: Podwójna oferta" }).tap();
    await expect(cost).toBeVisible();
    await expectNoAxeViolations(page);
  });
});
