// Taking back the last changes of the filters and the sort, one at a time, and resetting them all.
import {
  expect,
  expectCount,
  loadDatabase,
  openFilterPanel,
  resetSettings,
  test,
  WIDE,
} from "./support.ts";

test.use(WIDE);

test.describe("undo", () => {
  test("takes back the last changes one at a time", async ({ page }) => {
    await loadDatabase(page);
    await openFilterPanel(page);
    const undo = page.locator(".dock").getByRole("button", { name: "Cofnij" });
    await expect(undo).toBeDisabled();
    const goalkeeper = page.getByRole("button", { name: "Bramkarz", exact: true });
    const age = page.getByRole("columnheader", { name: /^Wiek/u });
    await goalkeeper.click();
    // A click on a column's heading sorts by it; age starts ascending.
    await age.getByRole("button").click();
    await expect(age).toHaveAttribute("aria-sort", "ascending");
    await resetSettings(page);
    await expect(goalkeeper).toHaveAttribute("aria-pressed", "false");
    await expect(age).not.toHaveAttribute("aria-sort");
    // The reset, then the sort, then the position.
    await undo.click();
    await expect(goalkeeper).toHaveAttribute("aria-pressed", "true");
    await expect(age).toHaveAttribute("aria-sort", "ascending");
    await undo.click();
    await expect(page.getByRole("columnheader", { name: /^OVR/u })).toHaveAttribute(
      "aria-sort",
      "descending",
    );
    await expect(age).not.toHaveAttribute("aria-sort");
    await expect(goalkeeper).toHaveAttribute("aria-pressed", "true");
    await undo.click();
    await expect(goalkeeper).toHaveAttribute("aria-pressed", "false");
    await expectCount(page, "62 zawodników");
    await expect(undo).toBeDisabled();
  });

  // Owner, 2026-11-05: the way back stands by the results; clearing the filters does not ask, so it must.
  test("takes a cleared filter back beside the results, without the panel", async ({ page }) => {
    await loadDatabase(page);
    const undo = page.locator(".results-bar").getByRole("button", { name: "Cofnij" });
    await expect(undo).toHaveCount(0);
    await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill("messi");
    await expectCount(page, "1 zawodnik");
    await page.getByRole("button", { name: "Wyczyść filtry" }).click();
    await expectCount(page, "62 zawodników");
    await undo.click();
    await expectCount(page, "1 zawodnik");
    await undo.click();
    await expectCount(page, "62 zawodników");
    await expect(undo).toHaveCount(0);
    await expect(page.locator("#results-title")).toBeFocused();
  });

  // A removed chip takes its button along, so the focus goes to what stands in its place.
  test("keeps the keyboard focus in the bar as the filters are removed", async ({ page }) => {
    await loadDatabase(page);
    const panel = await openFilterPanel(page);
    await panel.getByRole("group", { name: "Słabsza noga (1–5)" }).getByLabel("od").fill("1");
    await panel.getByText("Sylwetka", { exact: true }).click();
    await panel.getByRole("group", { name: "Wzrost (cm)" }).getByLabel("od").fill("180");
    const chips = page.getByRole("list", { name: "Aktywne filtry" }).getByRole("button");
    await expect(chips).toHaveCount(2);
    await chips.first().press("Enter");
    await expect(chips).toHaveCount(1);
    await expect(chips).toBeFocused();
    await chips.press("Enter");
    await expect(chips).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Więcej filtrów/u })).toBeFocused();
  });
});

test.describe("reset settings", () => {
  // "Resetuj" asks first; it brings the potential switch back too, and the chips' bar has the same pair.
  test("resets every setting after a question", async ({ page }) => {
    await loadDatabase(page);
    await openFilterPanel(page);
    await page.getByRole("checkbox", { name: "Pokaż potencjał" }).check();
    await page.getByRole("button", { name: "Bramkarz", exact: true }).click();
    const dock = page.locator(".dock");
    await dock.getByRole("button", { name: "Resetuj" }).click();
    const question =
      "Przywrócić domyślne filtry, sortowanie, kolumny, kolejność reguł remisu szczytu oraz widok bez potencjału i bez profilu po transferze? Wgrane pliki, język nazw i zapisane zestawy zostaną.";
    await expect(dock.getByText(question)).toBeVisible();
    await dock.getByRole("button", { name: "Anuluj" }).click();
    await expect(page.getByRole("button", { name: "Bramkarz", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(dock.getByRole("button", { name: "Resetuj" })).toBeFocused();
    await dock.getByRole("button", { name: "Resetuj" }).click();
    await expect(dock.getByRole("button", { name: "Resetuj" })).toBeFocused();
    await dock.getByRole("button", { name: "Resetuj" }).click();
    await expect(page.getByRole("button", { name: "Bramkarz", exact: true })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await expect(page.getByRole("checkbox", { name: "Pokaż potencjał" })).not.toBeChecked();
    // With nothing left to reset, the change can still be taken back from the same place.
    await expect(dock.getByRole("button", { name: "Cofnij" })).toBeFocused();
  });
});
