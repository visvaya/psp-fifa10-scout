// The filter panel's fields, attributes and boundary values on the wide screen.
import {
  expect,
  expectCount,
  loadDatabase,
  openFilterPanel,
  openSection,
  test,
} from "./support.ts";

test.describe("filter panel", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("hides potential until asked", async ({ page }) => {
    await loadDatabase(page);
    await openFilterPanel(page);
    await expect(page.getByRole("columnheader", { name: /^Potencjał/u })).toHaveCount(0);
    await page.getByRole("checkbox", { name: "Pokaż potencjał" }).check();
    await expect(page.getByRole("columnheader", { name: /^Potencjał/u })).toBeVisible();
    await expect(page.getByRole("group", { name: "Zapas rozwoju" })).toBeVisible();
  });

  test("rates players at a chosen position and sorts by it", async ({ page }) => {
    await loadDatabase(page);
    await openFilterPanel(page);
    const rating = page.getByRole("group", { name: "Ocena na pozycji" });
    // A choice of two groups names both, group by group in the order of its name.
    await expect(
      rating.getByRole("option", { name: "Skrzydłowy / boczny pomocnik (RWM/LWM; RM/LM)" }),
    ).toHaveCount(1);
    await rating
      .getByRole("combobox", { name: "Ocena na pozycji" })
      .selectOption({ label: "Boczny obrońca (RB/LB)" });
    const header = page.getByRole("columnheader", { name: /^OVR RB\/LB/u });
    await header.getByRole("button").click();
    await expect(header).toHaveAttribute("aria-sort", "descending");
    const gain = page.getByRole("columnheader", { name: /^Różnica RB\/LB/u });
    await gain.getByRole("button").click();
    await expect(gain).toHaveAttribute("aria-sort", "descending");
    const gainRange = rating.getByRole("group", { name: "Różnica do OVR" }).getByLabel("od");
    await gainRange.fill("99");
    await expect(page.getByText("Żaden zawodnik nie spełnia filtrów.")).toBeVisible();
    await gainRange.fill("");
    await rating.getByRole("group", { name: "OVR RB/LB" }).getByLabel("od").fill("99");
    await expect(page.getByText("Żaden zawodnik nie spełnia filtrów.")).toBeVisible();
    await page.getByRole("button", { name: "Usuń filtr: Ocena na pozycji" }).click();
    await expect(header).toHaveCount(0);
    await expectCount(page, "62 zawodników");
  });

  test("filters by several nationalities, an attribute range and a trait", async ({ page }) => {
    await loadDatabase(page);
    await openSection(page, "Klub");
    await page.getByRole("button", { name: "Argentina", exact: true }).click();
    await expectCount(page, "31 zawodników");
    await page.getByRole("button", { name: "Poland", exact: true }).click();
    await expectCount(page, "62 zawodników");
    await page.getByText("Atrybuty", { exact: true }).click();
    await page.getByLabel("Dodaj atrybut").selectOption({ label: "Szybkość" });
    await page.getByRole("group", { name: "Szybkość", exact: true }).getByLabel("od").fill("90");
    await expectCount(page, "1 zawodnik");
    // Each chip says what its filter takes.
    const chips = page.getByRole("list", { name: "Aktywne filtry" }).getByRole("button");
    await expect(chips).toHaveText(["Szybkość: od 90×", "Narodowość: Argentina, Poland×"]);
    await page.getByRole("button", { name: "Usuń atrybut: Szybkość" }).click();
    await page.getByText("Cechy", { exact: true }).click();
    await page
      .getByRole("group", { name: "Drybler techniczny", exact: true })
      .getByRole("button", { name: "tak" })
      .click();
    await expectCount(page, "1 zawodnik");
    await page.getByRole("button", { name: "Usuń filtr: Drybler techniczny: tak" }).click();
    await expectCount(page, "62 zawodników");
  });
});

// A phone's numeric keypad has no minus sign: a field that takes a negative value must not ask for it.
test.describe("number fields", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("lets the gain over the OVR be typed below 0", async ({ page }) => {
    await loadDatabase(page);
    await openFilterPanel(page);
    const rating = page.getByRole("group", { name: "Ocena na pozycji" });
    await rating
      .getByRole("combobox", { name: "Ocena na pozycji" })
      .selectOption({ label: "Boczny obrońca (RB/LB)" });
    const gainRange = rating.getByRole("group", { name: "Różnica do OVR" }).getByLabel("od");
    await expect(gainRange).not.toHaveAttribute("inputmode", "numeric");
    await expect(rating.getByRole("group", { name: "OVR RB/LB" }).getByLabel("od")).toHaveAttribute(
      "inputmode",
      "numeric",
    );
    await gainRange.pressSequentially("-2");
    await expect(gainRange).toHaveValue("-2");
  });
});
