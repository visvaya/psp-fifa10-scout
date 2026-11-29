// The career save comes back as picked, one file per button: a phone browser keeps one download per tap.
import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import type { Page } from "@playwright/test";
import { SYNTHETIC_DB_PATH, SYNTHETIC_SAVE_PATHS } from "../scripts/write-synthetic-db.ts";
import { expect, expectStored, pickGame, test } from "./support.ts";

test.use({ viewport: { width: 1280, height: 800 } });

/** The file one button downloads, with the name it suggests. */
const downloaded = async (page: Page, name: string) => {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: `Pobierz ${name}` }).click(),
  ]);
  return [download.suggestedFilename(), await readFile(await download.path())];
};

test("downloads each file of the stored save as picked, after a reload", async ({ page }) => {
  await page.goto("/");
  await pickGame(page, SYNTHETIC_DB_PATH);
  await page.getByLabel("Wybierz DATA.BIN i PARAM.SFO").setInputFiles([...SYNTHETIC_SAVE_PATHS]);
  await expectStored(page, "careerSave", { value: expect.anything() });
  await page.reload();
  await expect(page.getByRole("table")).toBeVisible();
  await page.getByRole("button", { name: "Pliki" }).click();
  const [dataBin, paramSfo] = SYNTHETIC_SAVE_PATHS;
  const picked = await Promise.all(
    [dataBin, paramSfo].map(async (file) => [basename(file), await readFile(file)]),
  );
  const saved = [
    await downloaded(page, basename(dataBin)),
    await downloaded(page, basename(paramSfo)),
  ];
  expect(saved).toEqual(picked);
});
