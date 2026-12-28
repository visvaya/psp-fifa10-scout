// The club view (roadmap 98): its formations and the best eleven on the pitch, with today's OVR and at
// the peak, the formation table and the substitutes.
import type { Locator, Page } from "@playwright/test";
import { CURVE_COLUMNS } from "../src/logic/overall-rating.ts";
import { table } from "../src/logic/test-support/player-fixtures.ts";
import { buildPlainSave, buildScoutDb } from "../src/logic/test-support/scout-db.ts";
import {
  expect,
  expectCount,
  firstCellOf,
  openFilterPanel,
  openView,
  pickGame,
  playerCard,
  test,
  viewRegion,
  WIDE,
} from "./support.ts";

const DIAMOND = [0, 3, 4, 6, 7, 11, 16, 18, 23, 29, 31];
const FOUR_FOUR_TWO = [0, 7, 6, 4, 3, 19, 18, 16, 15, 31, 29];
// A formation with one code twice: two centre-backs both as CB (5).
const TWO_AT_ONE = [0, 3, 5, 5, 7, 11, 17, 19, 15, 30, 29];

const formationRow = (id: number, codes: readonly number[]) => ({
  formationid: id,
  ...Object.fromEntries(codes.map((code, index) => [`position${String(index + 1)}`, code])),
});

/** A rising curve for the synthetic players: their peak OVR is higher than their OVR today. */
const RISING_CURVE = {
  id: 1,
  ...Object.fromEntries(CURVE_COLUMNS.map((column, index) => [column, 40 + index * 2])),
};

/** The synthetic game with three formations and a rising curve. */
const buildClubDb = () =>
  buildScoutDb([
    table("formations", [
      formationRow(373, DIAMOND),
      formationRow(374, FOUR_FOUR_TWO),
      formationRow(375, TWO_AT_ONE),
    ]),
    table("curves", [RISING_CURVE]),
  ]);

const loadClubCareer = async (page: Page) => {
  const { dataBin, paramSfo } = buildPlainSave();
  await page.goto("/");
  await pickGame(page, {
    name: "fifa.db",
    mimeType: "application/octet-stream",
    buffer: Buffer.from(buildClubDb()),
  });
  await page.getByLabel("Wybierz DATA.BIN i PARAM.SFO").setInputFiles([
    { name: "DATA.BIN", mimeType: "application/octet-stream", buffer: Buffer.from(dataBin) },
    { name: "PARAM.SFO", mimeType: "application/octet-stream", buffer: Buffer.from(paramSfo) },
  ]);
  await page.getByRole("button", { name: /^Pokaż zawodników/u }).click();
  await expectCount(page, "62\u00a0zawodników");
};

/** A formation's average OVR in the club table. */
const averageOf = (club: Locator, name: string) =>
  club
    .locator("table.forms tbody tr")
    .filter({ has: club.page().getByRole("button", { name, exact: true }) })
    .locator("td")
    .first();

test.describe("club view", () => {
  test.use(WIDE);

  test("shows the peak averages and names the chosen formation", async ({ page }) => {
    await loadClubCareer(page);
    await openFilterPanel(page);
    await page.getByRole("checkbox", { name: "Pokaż potencjał" }).check();
    await openView(page, "Mój klub");
    const club = viewRegion(page, "Mój klub");

    const today = club.getByRole("button", { name: "OVR dziś" });
    const peak = club.getByRole("button", { name: "szczyt OVR" });
    await expect(today).toHaveAttribute("aria-pressed", "true");
    await expect(peak).toHaveAttribute("aria-pressed", "false");
    await expect(club.getByRole("heading", { name: "Jedenastka: 4-1-2-1-2" })).toBeVisible();
    await expect(averageOf(club, "4-1-2-1-2 (obecna)")).toHaveText("53,6");
    await expect(averageOf(club, "4-4-2")).toHaveText("53,8");

    await peak.click();
    await expect(peak).toHaveAttribute("aria-pressed", "true");
    await expect(today).toHaveAttribute("aria-pressed", "false");
    await expect(averageOf(club, "4-1-2-1-2 (obecna)")).toHaveText("77,8");
    await expect(averageOf(club, "4-4-2")).toHaveText("77,8");

    await club.getByRole("button", { name: "4-4-2" }).click();
    await expect(club.getByRole("heading", { name: "Jedenastka: 4-4-2" })).toBeVisible();
    await expect(averageOf(club, "4-1-2-1-2 (obecna)")).toHaveText("77,8");
    await expect(averageOf(club, "4-4-2")).toHaveText("77,8");

    // The eleven on the pitch in position order, the goalkeeper first.
    const eleven = club.getByRole("list", { name: "Jedenastka: 4-4-2" });
    await expect(eleven.locator(":scope > li")).toHaveCount(11);
    await expect(eleven.locator(":scope > li button")).toHaveCount(11);
    await expect(eleven.locator(":scope > li .face")).toHaveCount(11);
    await expect(eleven.locator(":scope > li").first().locator("small")).toHaveText("GK");
    const tops = await eleven.locator(":scope > li").evaluateAll((items) => {
      const topsInPitch: number[] = [];
      for (const item of items) {
        const pitch = item.closest(".pitch")?.getBoundingClientRect();
        const box = item.getBoundingClientRect();
        topsInPitch.push(pitch ? (box.top - pitch.top) / pitch.height : 0);
      }
      return topsInPitch;
    });
    expect(tops[0]).toBeGreaterThan(tops.at(-1) ?? 1);

    // A player of the eleven opens his card, the open place is marked, and the focus returns to it.
    const player = club.locator(".eleven-list [data-player-id]").first();
    // The ring is white on the green pitch, where the usual green one would not show.
    await player.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(player).toBeFocused();
    await expect(player).toHaveCSS("outline-color", "rgb(255, 255, 255)");
    const name = (await player.locator(".visually-hidden").innerText()).trim();
    await player.click();
    const card = playerCard(page, name);
    await expect(card).toBeVisible();
    await expect(club.locator(".pitch-open [data-player-id]")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(card).toBeHidden();
    await expect(player).toBeFocused();
    await expect(club.locator(".pitch-open")).toHaveCount(0);
  });
});

test.describe("club view with the profile at its peak", () => {
  test.use(WIDE);

  test("ranks the club by today's OVR while the list shows the profile at its peak", async ({
    page,
  }) => {
    await loadClubCareer(page);
    await openFilterPanel(page);
    await page.getByRole("checkbox", { name: "Pokaż potencjał" }).check();
    const overall = await firstCellOf(page, "OVR");
    const before = await overall.textContent();
    await page.getByRole("checkbox", { name: "Profil w szczycie" }).check();
    // The list's first OVR changes once the profile at the peak is built and shown.
    await expect.poll(() => overall.textContent()).not.toBe(before);
    await openView(page, "Mój klub");
    const club = viewRegion(page, "Mój klub");
    await expect(club.getByRole("button", { name: "OVR dziś" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(averageOf(club, "4-1-2-1-2 (obecna)")).toHaveText("53,6");
    await expect(averageOf(club, "4-4-2")).toHaveText("53,8");
  });
});

/** The pairs of player cells on the club's pitch whose boxes overlap at the current viewport. */
const overlapsOnPitch = async (club: Locator): Promise<string[]> =>
  club.locator(".eleven-list > li").evaluateAll((items) => {
    const boxes = [];
    for (const item of items) boxes.push(item.getBoundingClientRect());
    const found: string[] = [];
    for (const [one, first] of boxes.entries()) {
      for (const [two, second] of boxes.entries()) {
        if (two <= one) continue;
        if (
          first.left < second.right - 0.5 &&
          second.left < first.right - 0.5 &&
          first.top < second.bottom - 0.5 &&
          second.top < first.bottom - 0.5
        )
          found.push(`${String(one)}-${String(two)}`);
      }
    }
    return found;
  });

/** Presses one formation row, checks its eleven is shown, then goes on to the next row. */
const checkFormationRow = async (club: Locator, rows: Locator, index: number): Promise<void> => {
  if (index >= 3) return;
  const button = rows.nth(index).locator("button");
  const text = (await button.innerText()).replace(" (obecna)", "");
  await button.click();
  await expect(club.locator("#eleven-title")).toHaveText(`Jedenastka: ${text}`);
  expect(await overlapsOnPitch(club)).toEqual([]);
  await checkFormationRow(club, rows, index + 1);
};

test.describe("club view on a phone", () => {
  test.use({ viewport: { width: 360, height: 844 } });

  // No two players of any formation overlap at 360 px, also with one code twice.
  test("places every formation's eleven without overlaps at 360 px", async ({ page }) => {
    await loadClubCareer(page);
    await openView(page, "Mój klub");
    const club = viewRegion(page, "Mój klub");
    const rows = club.locator("table.forms tbody tr");
    await expect(rows).toHaveCount(3);
    await checkFormationRow(club, rows, 0);
  });

  test("follows a text size changed while the pitch shows", async ({ page }) => {
    await loadClubCareer(page);
    await openView(page, "Mój klub");
    const pitch = viewRegion(page, "Mój klub").locator(".pitch");
    await expect(pitch).not.toHaveClass(/pitch-plain/u);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "20px";
    });
    await expect(pitch).toHaveClass(/pitch-plain/u);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "";
    });
    await expect(pitch).not.toHaveClass(/pitch-plain/u);
  });

  // From 125 % text (20 px root) the pitch gives way to a plain ordered list, still in position order.
  for (const rootPx of [20, 32]) {
    test(`falls back to a plain list with a ${String(rootPx)} px root text`, async ({ page }) => {
      await loadClubCareer(page);
      await page.evaluate((px) => {
        document.documentElement.style.fontSize = `${String(px)}px`;
      }, rootPx);
      await openView(page, "Mój klub");
      const club = viewRegion(page, "Mój klub");
      await expect(club.locator(".pitch")).toHaveClass(/pitch-plain/u);
      const items = club.locator(".eleven-list > li");
      await expect(items).toHaveCount(11);
      await expect(items.first()).not.toHaveAttribute("style");
      const position = await items.first().evaluate((item) => getComputedStyle(item).position);
      expect(position).toBe("static");
      await expect(items.first().locator("small")).toHaveText("GK");
    });
  }
});
