// The club view (roadmap 98): its formations and the best eleven, with today's OVR and at the peak.
import type { Locator, Page } from "@playwright/test";
import { CURVE_COLUMNS } from "../src/logic/overall-rating.ts";
import { table } from "../src/logic/test-support/player-fixtures.ts";
import { buildPlainSave, buildScoutDb } from "../src/logic/test-support/scout-db.ts";
import {
  expect,
  expectCount,
  firstCellOf,
  openView,
  pickGame,
  test,
  viewRegion,
  WIDE,
} from "./support.ts";

const DIAMOND = [0, 3, 4, 6, 7, 11, 16, 18, 23, 29, 31];
const FOUR_FOUR_TWO = [0, 7, 6, 4, 3, 19, 18, 16, 15, 31, 29];

const formationRow = (id: number, codes: readonly number[]) => ({
  formationid: id,
  ...Object.fromEntries(codes.map((code, index) => [`position${String(index + 1)}`, code])),
});

/** A rising curve for the synthetic players: their peak OVR is higher than their OVR today. */
const RISING_CURVE = {
  id: 1,
  ...Object.fromEntries(CURVE_COLUMNS.map((column, index) => [column, 40 + index * 2])),
};

/** The synthetic game with two formations and a rising curve. */
const buildClubDb = () =>
  buildScoutDb([
    table("formations", [formationRow(373, DIAMOND), formationRow(374, FOUR_FOUR_TWO)]),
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
    .locator("table.formation-table tbody tr")
    .filter({ has: club.page().getByRole("button", { name, exact: true }) })
    .locator("td")
    .first();

test.describe("club view", () => {
  test.use(WIDE);

  test("shows the peak averages and names the chosen formation", async ({ page }) => {
    await loadClubCareer(page);
    await page.getByRole("checkbox", { name: "Pokaż potencjał" }).check();
    await openView(page, "Mój klub");
    const club = viewRegion(page, "Mój klub");

    await expect(club.getByRole("radio", { name: "OVR dziś" })).toBeChecked();
    await expect(club.getByRole("heading", { name: "Jedenastka: 4-1-2-1-2" })).toBeVisible();
    await expect(averageOf(club, "4-1-2-1-2 (obecna)")).toHaveText("53,6");
    await expect(averageOf(club, "4-4-2")).toHaveText("53,8");

    await club.getByRole("radio", { name: "szczyt OVR" }).check();
    await expect(averageOf(club, "4-1-2-1-2 (obecna)")).toHaveText("77,8");
    await expect(averageOf(club, "4-4-2")).toHaveText("77,8");

    await club.getByRole("button", { name: "4-4-2" }).click();
    await expect(club.getByRole("heading", { name: "Jedenastka: 4-4-2" })).toBeVisible();
    await expect(averageOf(club, "4-1-2-1-2 (obecna)")).toHaveText("77,8");
    await expect(averageOf(club, "4-4-2")).toHaveText("77,8");

    // A player of the eleven opens his card, and the focus returns to his place in it.
    const player = club.locator(".eleven-list [data-player-id]").first();
    const name = (await player.innerText()).trim();
    await player.click();
    const card = page.getByRole("dialog", { name });
    await expect(card).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(card).toBeHidden();
    await expect(player).toBeFocused();
  });

  test("ranks the club by today's OVR while the list shows the profile at its peak", async ({
    page,
  }) => {
    await loadClubCareer(page);
    await page.getByRole("checkbox", { name: "Pokaż potencjał" }).check();
    const overall = await firstCellOf(page, "OVR");
    const before = await overall.textContent();
    await page.getByRole("checkbox", { name: "Profil w szczycie" }).check();
    // The list's first OVR changes once the profile at the peak is built and shown.
    await expect.poll(() => overall.textContent()).not.toBe(before);
    await openView(page, "Mój klub");
    const club = viewRegion(page, "Mój klub");
    await expect(club.getByRole("radio", { name: "OVR dziś" })).toBeChecked();
    await expect(averageOf(club, "4-1-2-1-2 (obecna)")).toHaveText("53,6");
    await expect(averageOf(club, "4-4-2")).toHaveText("53,8");
  });
});
