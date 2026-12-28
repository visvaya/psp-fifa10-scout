// What a career adds to the card, and the filters by the same values.
import {
  cardValue,
  expect,
  expectCount,
  loadCareer,
  openCardSection,
  openSection,
  playerCard,
  showPotential,
  test,
} from "./support.ts";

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
    await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill("messi");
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
      await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill("brozek");
      await page.getByRole("button", { name: /^Paweł Brożek/u }).click();
      return playerCard(page, "Paweł Brożek");
    };
    let card = await open();
    await expect(card.getByRole("checkbox", { name: "Pokaż szczyt OVR" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(card).toBeHidden();
    await showPotential(page);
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
