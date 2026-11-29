// The career save comes back as picked, so the game can return to it.
import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import type { Download } from "@playwright/test";
import { SYNTHETIC_DB_PATH, SYNTHETIC_SAVE_PATHS } from "../scripts/write-synthetic-db.ts";
import { expect, expectStored, pickGame, test } from "./support.ts";

test.use({ viewport: { width: 1280, height: 800 } });

test("downloads the stored save as picked, after a reload", async ({ page }) => {
  await page.goto("/");
  await pickGame(page, SYNTHETIC_DB_PATH);
  await page.getByLabel("Wybierz DATA.BIN i PARAM.SFO").setInputFiles([...SYNTHETIC_SAVE_PATHS]);
  await expectStored(page, "careerSave", { value: expect.anything() });
  await page.reload();
  await expect(page.getByRole("table")).toBeVisible();
  await page.getByRole("button", { name: "Pliki" }).click();
  const downloads: Download[] = [];
  page.on("download", (download) => downloads.push(download));
  await page.getByRole("button", { name: "Pobierz zapis kariery" }).click();
  await expect.poll(() => downloads.length).toBe(2);
  const saved = await Promise.all(
    downloads.map(async (download) => [
      download.suggestedFilename(),
      await readFile(await download.path()),
    ]),
  );
  const picked = await Promise.all(
    SYNTHETIC_SAVE_PATHS.map(async (file) => [basename(file), await readFile(file)]),
  );
  expect(saved).toEqual(picked);
});
