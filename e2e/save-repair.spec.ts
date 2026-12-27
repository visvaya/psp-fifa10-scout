// A career save whose season end loops: the repair screen shortens one squad player's contract and
// downloads the repaired DATA.BIN and PARAM.SFO, one file per tap.
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import {
  SYNTHETIC_STUCK_DB_PATH,
  SYNTHETIC_STUCK_SAVE_PATHS,
} from "../scripts/write-synthetic-db.ts";
import { STUCK_PLAYER_ID } from "../src/logic/test-support/stuck-save.ts";
import {
  expect,
  expectNoAxeViolations,
  expectNoHorizontalOverflow,
  pickGame,
  PHONE,
  test,
} from "./support.ts";

test.use(PHONE);

/** The repaired file one button downloads, with the name it suggests. */
const downloaded = async (page: Page, name: string) => {
  const repair = page.locator(".save-repair");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    repair.getByRole("button", { name: `Pobierz poprawiony ${name}`, exact: true }).click(),
  ]);
  return { name: download.suggestedFilename(), bytes: await readFile(await download.path()) };
};

test("repairs a stuck season and downloads the repaired save files", async ({ page }) => {
  await page.goto("/");
  await pickGame(page, SYNTHETIC_STUCK_DB_PATH);
  await page
    .getByLabel("Wybierz DATA.BIN i PARAM.SFO")
    .setInputFiles([...SYNTHETIC_STUCK_SAVE_PATHS]);
  const repair = page.locator(".save-repair");
  await expect(
    repair.getByRole("heading", { name: "Koniec sezonu może się zawiesić" }),
  ).toBeVisible();
  await expect(repair.getByText(/Narzędzie nie\s+znalazło/u)).toBeHidden();
  const player = repair.getByLabel("Zawodnik, któremu skrócić kontrakt");
  await expect(player).toHaveValue("");
  await player.selectOption(String(STUCK_PLAYER_ID));
  await expect(player.locator("option", { hasText: "Paweł Brożek" })).toHaveText(
    /^Paweł Brożek, OVR \d+, kontrakt do\s2011$/u,
  );
  await expect(
    repair.getByText(/Poprawiony zapis jest gotowy: Paweł Brożek, kontrakt do\s2010\./u),
  ).toBeVisible();
  await expectNoAxeViolations(page);

  const dataBin = await downloaded(page, "DATA.BIN");
  const paramSfo = await downloaded(page, "PARAM.SFO");
  expect(dataBin.name).toBe("DATA.BIN");
  expect(paramSfo.name).toBe("PARAM.SFO");
  const picked = await readFile(SYNTHETIC_STUCK_SAVE_PATHS[0]);
  expect(dataBin.bytes).toHaveLength(picked.length);
  expect(dataBin.bytes.equals(picked)).toBe(false);

  // The original save stays as it was loaded, and the repair leaves its own save alone.
  const [original] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Pobierz DATA.BIN", exact: true }).click(),
  ]);
  expect(await readFile(await original.path())).toEqual(picked);

  await repair.locator("summary").click();
  await expect(repair.locator("dt", { hasText: "Co się zmienia?" })).toBeVisible();
  await expectNoAxeViolations(page);
  await expectNoHorizontalOverflow(page);
  expect(
    await page.locator(".start").evaluate((start) => start.scrollWidth <= start.clientWidth),
  ).toBe(true);
});
