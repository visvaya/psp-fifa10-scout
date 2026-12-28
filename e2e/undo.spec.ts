// Taking back the last changes of the filters and the sort, one at a time, and resetting them all.
import { expect, expectCount, loadDatabase, resetSettings, test, WIDE } from "./support.ts";

test.use(WIDE);

test.describe("undo", () => {
  test("takes back the last changes one at a time", async ({ page }) => {
    await loadDatabase(page);
    const undo = page.locator(".reset-filters").getByRole("button", { name: "Cofnij" });
    await expect(undo).toBeDisabled();
    const goalkeeper = page.getByRole("checkbox", { name: "Bramkarz" });
    const age = page.getByRole("columnheader", { name: /^Wiek/u });
    await goalkeeper.check();
    // A click on a column's heading sorts by it; age starts ascending.
    await age.getByRole("button").click();
    await expect(age).toHaveAttribute("aria-sort", "ascending");
    await resetSettings(page);
    await expect(goalkeeper).not.toBeChecked();
    expect(await age.getAttribute("aria-sort")).toBeNull();
    // The reset, then the sort, then the position.
    await undo.click();
    await expect(goalkeeper).toBeChecked();
    await expect(age).toHaveAttribute("aria-sort", "ascending");
    await undo.click();
    await expect(page.getByRole("columnheader", { name: /^OVR/u })).toHaveAttribute(
      "aria-sort",
      "descending",
    );
    expect(await age.getAttribute("aria-sort")).toBeNull();
    await expect(goalkeeper).toBeChecked();
    await undo.click();
    await expect(goalkeeper).not.toBeChecked();
    await expectCount(page, "62 zawodników");
    await expect(undo).toBeDisabled();
  });

  // A removed chip takes its button along, so the focus goes to what stands in its place.
  test("keeps the keyboard focus in the bar as the filters are removed", async ({ page }) => {
    await loadDatabase(page);
    await page.getByRole("checkbox", { name: "Bramkarz" }).check();
    await page.getByRole("searchbox", { name: "Nazwisko" }).fill("a");
    const chips = page.getByRole("list", { name: "Aktywne filtry" }).getByRole("button");
    await expect(chips).toHaveCount(2);
    await chips.first().press("Enter");
    await expect(chips).toHaveCount(1);
    await expect(chips).toBeFocused();
    await chips.press("Enter");
    await expect(chips).toHaveCount(0);
    const undo = page.locator(".chips-bar").getByRole("button", { name: "Cofnij" });
    await expect(undo).toBeFocused();
  });
});

test.describe("reset settings", () => {
  // "Resetuj" asks first; it brings the potential switch back too, and the chips' bar has the same pair.
  test("resets every setting after a question", async ({ page }) => {
    await loadDatabase(page);
    await page.getByRole("checkbox", { name: "Pokaż potencjał" }).check();
    await page.getByRole("checkbox", { name: "Bramkarz" }).check();
    const chipsBar = page.locator(".chips-bar");
    await chipsBar.getByRole("button", { name: "Resetuj" }).click();
    const question =
      "Przywrócić domyślne filtry, sortowanie, kolumny, kolejność reguł remisu szczytu oraz widok bez potencjału i bez profilu po transferze? Wgrane pliki, język nazw i zapisane zestawy zostaną.";
    await expect(chipsBar.getByText(question)).toBeVisible();
    await chipsBar.getByRole("button", { name: "Anuluj" }).click();
    await expect(page.getByRole("checkbox", { name: "Bramkarz" })).toBeChecked();
    await expect(chipsBar.getByRole("button", { name: "Resetuj" })).toBeFocused();
    await chipsBar.getByRole("button", { name: "Resetuj" }).click();
    await expect(chipsBar.getByRole("button", { name: "Resetuj" })).toBeFocused();
    await chipsBar.getByRole("button", { name: "Resetuj" }).click();
    await expect(page.getByRole("checkbox", { name: "Bramkarz" })).not.toBeChecked();
    await expect(page.getByRole("checkbox", { name: "Pokaż potencjał" })).not.toBeChecked();
    // With nothing left to reset, the change can still be taken back from the same place.
    await expect(chipsBar.getByRole("button", { name: "Cofnij" })).toBeFocused();
  });
});
