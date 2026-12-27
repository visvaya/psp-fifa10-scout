// Writes a synthetic fifa.db and a Polish language file for the browser tests, so they never need
// the game's data, and plain career saves: one for the game above and one stuck at the season end with
// its own game database.
//
// Usage: node scripts/write-synthetic-db.ts
// Output: .e2e-data/fifa.db, .e2e-data/pol_pl.loc, .e2e-data/string.idx, a plain career save in
// .e2e-data/save/, and a stuck save with its game in .e2e-data/save-stuck/ and .e2e-data/fifa-stuck.db
// (git-ignored).
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  buildPlainSave,
  buildScoutDb,
  buildScoutLocale,
} from "../src/logic/test-support/scout-db.ts";
import { stuckCareerSave, stuckDatabase } from "../src/logic/test-support/stuck-save.ts";

export const SYNTHETIC_DB_PATH = path.join(".e2e-data", "fifa.db");
export const SYNTHETIC_LOCALE_PATHS = [
  path.join(".e2e-data", "pol_pl.loc"),
  path.join(".e2e-data", "string.idx"),
] as const;
export const SYNTHETIC_SAVE_PATHS = [
  path.join(".e2e-data", "save", "DATA.BIN"),
  path.join(".e2e-data", "save", "PARAM.SFO"),
] as const;
export const SYNTHETIC_STUCK_DB_PATH = path.join(".e2e-data", "fifa-stuck.db");
export const SYNTHETIC_STUCK_SAVE_PATHS = [
  path.join(".e2e-data", "save-stuck", "DATA.BIN"),
  path.join(".e2e-data", "save-stuck", "PARAM.SFO"),
] as const;

if (import.meta.main) {
  mkdirSync(path.dirname(SYNTHETIC_DB_PATH), { recursive: true });
  writeFileSync(SYNTHETIC_DB_PATH, buildScoutDb());
  const { loc, idx } = buildScoutLocale();
  writeFileSync(SYNTHETIC_LOCALE_PATHS[0], loc);
  writeFileSync(SYNTHETIC_LOCALE_PATHS[1], idx);
  mkdirSync(path.dirname(SYNTHETIC_SAVE_PATHS[0]), { recursive: true });
  const { dataBin, paramSfo } = buildPlainSave();
  writeFileSync(SYNTHETIC_SAVE_PATHS[0], dataBin);
  writeFileSync(SYNTHETIC_SAVE_PATHS[1], paramSfo);
  const stuckDb = stuckDatabase();
  writeFileSync(SYNTHETIC_STUCK_DB_PATH, stuckDb);
  const stuck = stuckCareerSave(stuckDb);
  mkdirSync(path.dirname(SYNTHETIC_STUCK_SAVE_PATHS[0]), { recursive: true });
  writeFileSync(SYNTHETIC_STUCK_SAVE_PATHS[0], stuck.dataBin);
  writeFileSync(SYNTHETIC_STUCK_SAVE_PATHS[1], stuck.paramSfo);
  console.log(
    `Wrote ${[
      SYNTHETIC_DB_PATH,
      ...SYNTHETIC_LOCALE_PATHS,
      ...SYNTHETIC_SAVE_PATHS,
      SYNTHETIC_STUCK_DB_PATH,
      ...SYNTHETIC_STUCK_SAVE_PATHS,
    ].join(", ")}`,
  );
}
