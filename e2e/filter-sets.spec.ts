import type { Page } from "@playwright/test";
import {
  expect,
  expectCount,
  expectStored,
  loadDatabase,
  openFilterPanel,
  resetSettings,
  test,
  WIDE,
} from "./support.ts";

/** Opens the filter panel on a phone-free wide view and sets the goalkeeper position. */
const openWithGoalkeeper = async (page: Page) => {
  await loadDatabase(page);
  const panel = await openFilterPanel(page);
  await panel.getByRole("button", { name: "Bramkarz", exact: true }).click();
  return panel;
};

test.describe("filter sets", () => {
  test.use(WIDE);

  // Save the filters and sort under a name, clear them, load them back; the set survives a reload.
  test("saves, loads, renames and deletes a named set of filters", async ({ page }) => {
    const panel = await openWithGoalkeeper(page);
    await page.getByRole("columnheader", { name: /^Wiek/u }).getByRole("button").click();
    // The list counts again after a moment (a deferred value): wait for the filtered count.
    await expect(page.locator(".count")).not.toHaveText(/^62\u00a0/u);
    const shown = (await page.locator(".count").textContent()) ?? "";
    await panel.getByText("Zapisane zestawy", { exact: true }).click();
    await panel.getByLabel("Nazwa zestawu").fill("Bramkarze");
    await panel.getByRole("button", { name: "Zapisz bieżące filtry" }).click();
    await resetSettings(page);
    await expectCount(page, "62 zawodników");
    await expectStored(page, "preferences", { value: { filterSets: [{ name: "Bramkarze" }] } });
    await page.reload();
    const opened = await openFilterPanel(page);
    await opened.getByText("Zapisane zestawy", { exact: true }).click();
    await opened.getByRole("button", { name: "Wczytaj zestaw „Bramkarze”" }).click();
    await expect(opened.getByRole("button", { name: "Bramkarz", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.locator(".count")).toHaveText(shown);
    await expect(page.getByRole("columnheader", { name: /^Wiek/u })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
    // A taken name overwrites; renaming and deleting act on the named set.
    await opened.getByLabel("Nazwa zestawu").fill("Bramkarze");
    await expect(opened.getByRole("button", { name: "Nadpisz zestaw", exact: true })).toBeVisible();
    await opened.getByLabel("Nazwa zestawu").fill("");
    await opened.getByRole("button", { name: "Zmień nazwę zestaw „Bramkarze”" }).click();
    // The editor takes the focus; an empty name is refused with the reason, the editor stays open.
    const newName = opened.getByLabel("Nowa nazwa zestawu „Bramkarze”");
    await expect(newName).toBeFocused();
    await newName.fill(" ");
    await opened.getByRole("button", { name: "Zapisz nazwę zestaw „Bramkarze”" }).click();
    await expect(opened.getByRole("alert")).toHaveText("Wpisz nazwę zestawu.");
    await expect(newName).toBeFocused();
    await newName.fill("Na bramkę");
    await expect(opened.getByRole("alert")).toBeHidden();
    await expect(newName).not.toHaveAttribute("aria-invalid", "true");
    await opened.getByRole("button", { name: "Zapisz nazwę zestaw „Bramkarze”" }).click();
    await expect(
      opened.getByRole("button", { name: "Zmień nazwę zestaw „Na bramkę”" }),
    ).toBeFocused();
    await opened.getByRole("button", { name: "Usuń zestaw „Na bramkę”" }).click();
    await expect(opened.getByText("Brak zapisanych zestawów", { exact: false })).toBeVisible();
  });
});

test.describe("filter set overwrite", () => {
  test.use(WIDE);

  // A set takes the current filters only after the question; either answer gives the focus back.
  test("overwrites a saved set with the current filters after asking", async ({ page }) => {
    const panel = await openWithGoalkeeper(page);
    await panel.getByText("Zapisane zestawy", { exact: true }).click();
    await panel.getByLabel("Nazwa zestawu").fill("Moi");
    await panel.getByRole("button", { name: "Zapisz bieżące filtry" }).click();
    await panel.getByRole("button", { name: "Bramkarz", exact: true }).click();
    await panel.getByRole("button", { name: "Napastnik", exact: true }).click();
    const overwrite = panel.getByRole("button", { name: "Nadpisz zestaw „Moi”" });
    await overwrite.click();
    await expect(
      panel.getByText("Zastąpić filtry i sortowanie zestawu „Moi” bieżącymi?"),
    ).toBeVisible();
    await panel.getByRole("button", { name: "Anuluj zestaw „Moi”" }).click();
    await expect(overwrite).toBeFocused();
    await overwrite.click();
    const confirm = panel.getByRole("button", { name: "Nadpisz zestaw „Moi”" });
    await expect(confirm).toBeFocused();
    // The focused button carries the question for screen readers.
    await expect(confirm).toHaveAccessibleDescription(
      "Zastąpić filtry i sortowanie zestawu „Moi” bieżącymi?",
    );
    await confirm.click();
    await expect(overwrite).toBeFocused();
    await resetSettings(page);
    await panel.getByRole("button", { name: "Wczytaj zestaw „Moi”" }).click();
    await expect(panel.getByRole("button", { name: "Napastnik", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(panel.getByRole("button", { name: "Bramkarz", exact: true })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });
});
