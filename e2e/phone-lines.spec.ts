// The line under each name on the phone rows: position, age and club, shortened whole part by part.
import type { Page } from "@playwright/test";
import { chooseColumn, expect, filterByAttributes, loadDatabase, PHONE, test } from "./support.ts";

interface LineState {
  readonly parts: number;
  readonly swap: string | null;
}

/** Each shown line's count of whole parts and its fade marker. */
const lineStates = (page: Page): Promise<LineState[]> =>
  page.locator(".player-row-meta").evaluateAll((all) =>
    all.map((line) => ({
      parts: Number(line.getAttribute("data-parts")),
      swap: line.getAttribute("data-swap"),
    })),
  );

/** Some line has fewer parts than before and a new fade marker: its fade replayed. */
const someLineFaded = (before: readonly LineState[], after: readonly LineState[]): boolean =>
  after.some(
    ({ parts, swap }, index) =>
      parts < (before[index]?.parts ?? 0) && swap !== null && swap !== before[index]?.swap,
  );

test.describe("phone name lines", () => {
  test.use(PHONE);

  // A row already shown fades its line in when it loses a part, as a name does (owner, 2026-11-05):
  // here the age leaves the line for its own column.
  test("fades the line under a name in when it loses a part", async ({ page }) => {
    await loadDatabase(page);
    await filterByAttributes(page, "Przyspieszenie", "Szybkość", "Drybling", "Wytrzymałość");
    await expect(page.locator(".player-row-meta").first()).toHaveAttribute("data-parts");
    await expect(page.locator(".player-row-meta").first()).toContainText("lat");
    const before = await lineStates(page);
    await chooseColumn(page, "Wiek");
    await page.getByRole("button", { name: "Kolumny", exact: true }).click();
    await expect.poll(async () => someLineFaded(before, await lineStates(page))).toBe(true);
    expect((await lineStates(page))[0]?.parts ?? Number.POSITIVE_INFINITY).toBeLessThan(
      before[0]?.parts ?? 0,
    );
  });
});
