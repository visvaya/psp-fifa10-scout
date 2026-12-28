// One field's filter cleared at once, the others kept.
import { expect, expectCount, loadDatabase, openFilterPanel, test } from "./support.ts";

test.describe("clearing one field", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("clears all chosen positions, or a range, with one button", async ({ page }) => {
    await loadDatabase(page);
    const panel = await openFilterPanel(page);
    const positions = panel.getByRole("group", { name: "Pozycje", exact: true });
    const clearPositions = panel.getByRole("button", { name: "Wyczyść: Pozycje" });
    // The button shows only while the field filters.
    await expect(clearPositions).toBeHidden();
    await positions.getByRole("button", { name: "Bramkarz", exact: true }).click();
    await positions.getByRole("button", { name: "Napastnik", exact: true }).click();
    const age = panel.getByRole("group", { name: "Wiek", exact: true });
    await age.getByLabel("do").fill("25");
    await expect(page.locator(".count")).not.toHaveText(/^62\s/u);
    await clearPositions.click();
    await expect(positions.locator('button[aria-pressed="true"]')).toHaveCount(0);
    // The button leaves with the filter; the keyboard stays in the field, on its first value.
    await expect(positions.getByRole("button", { name: "Bramkarz", exact: true })).toBeFocused();
    await expect(age.getByLabel("do")).toHaveValue("25");
    await panel.getByRole("button", { name: "Wyczyść: Wiek" }).click();
    await expect(age.getByLabel("do")).toHaveValue("");
    await expectCount(page, "62 zawodników");
  });
});

test.describe("clear button under the header", () => {
  // Scrolled under the panel's header, a field's clear button stays behind it (owner, 2026-11-05).
  test("keeps a field's clear button under the panel's header", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loadDatabase(page);
    const dialog = await openFilterPanel(page);
    await dialog
      .getByRole("group", { name: "Pozycje", exact: true })
      .getByRole("button", { name: "Napastnik", exact: true })
      .click();
    const clear = dialog.getByRole("button", { name: "Wyczyść: Pozycje" });
    // The panel body scrolls under the fixed header; the clear button never paints over it.
    const result = await clear.evaluate((button) => {
      const panel = button.closest(".filter-panel");
      const header = panel?.querySelector(".filter-panel-head");
      const body = button.closest(".filter-panel-body");
      if (header === null || header === undefined || body === null) return null;
      const headerBox = header.getBoundingClientRect();
      const bodyBox = body.getBoundingClientRect();
      // Scrolled until the button's place is the header's.
      const middle = headerBox.top + headerBox.height / 2;
      const before = button.getBoundingClientRect();
      body.scrollBy(0, before.top + before.height / 2 - middle);
      const box = button.getBoundingClientRect();
      const top = document.elementFromPoint(box.left + box.width / 2, middle);
      return {
        bodyBelowHeader: bodyBox.top >= headerBox.bottom - 1,
        headerOnTop: header.contains(top),
        scrolled: box.top < headerBox.bottom,
      };
    });
    expect(result).toEqual({ bodyBelowHeader: true, headerOnTop: true, scrolled: true });
  });

  // Clearing the rating's bounds keeps its position, so the column stays.
  test("clears the position rating bounds and keeps the position", async ({ page }) => {
    await loadDatabase(page);
    const panel = await openFilterPanel(page);
    const rating = panel.getByRole("group", { name: "Ocena na pozycji" });
    await rating
      .getByRole("combobox", { name: "Ocena na pozycji" })
      .selectOption({ label: "Boczny obrońca (RB/LB)" });
    await rating.getByRole("group", { name: "OVR RB/LB" }).getByLabel("od").fill("99");
    await expect(page.getByText("Żaden zawodnik nie spełnia filtrów.")).toBeVisible();
    await panel.getByRole("button", { name: "Wyczyść: OVR RB/LB" }).click();
    await expectCount(page, "62 zawodników");
    await expect(page.getByRole("columnheader", { name: /^OVR RB\/LB/u })).toBeVisible();
  });
});
