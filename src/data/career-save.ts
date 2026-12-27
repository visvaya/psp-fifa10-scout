// FIFA 10 (PSP) career and squads saves (decrypted DATA.BIN): a 16-byte header, then fifa.db table
// data blocks in fixed slots with zero padding. Each chunk: u32 4, u32 table index in fifa.db order,
// u32 block length, the block (u32 rows, u32 fifa.db directory offset, records), u32 + string pool,
// u32 + bitmap with one bit per fifa.db row (set = row replaced). The table the game then uses is the
// fifa.db rows left unmarked plus the chunk's rows: a full bitmap replaces the table, a partial one
// replaces or drops single rows, an empty one with rows adds them (a new season's rtsg). The save is
// untrusted input.
import { birthdateToDate, num, readRecords, readTable, stringReader, writeField } from "./ea-db.ts";
import type { EaDb, EaDbRow, EaDbTable } from "./ea-db.ts";
import { withoutSaveEncryption } from "./param-sfo.ts";
import { SaveFormatError } from "./save-format-error.ts";

const FILE_HEADER_BYTES = 16;
const CHUNK_HEAD_BYTES = 20;
const CHUNK_TAG = 4;
/** String fields at or above this value point into the chunk's own pool. */
const SAVE_STRING_BASE = 0xc7000000;
/** fixtures.game_number and team_manager.last_game_number: days since 1582-10-14, then a 10-bit index. */
const GAME_INDEX_SCALE = 1024;
/** formations.position1..11 hold the starting eleven; position12 and 13 the bench codes. */
const STARTING_ELEVEN = 11;

/** Rows of the tables the save replaces, keyed by table name. */
export type CareerSave = ReadonlyMap<string, readonly EaDbRow[]>;

type CareerTable =
  | "teamplayerlinks"
  | "playerstats"
  | "career_overall_history"
  | "career_extra_user_team_info"
  | "career_transfer_list"
  | "career_youth_accademy"
  | "career_players_grown_attributes";

/** Whether the bit of each of the first `count` rows from `offset` is set, LSB first. */
const rowBits = (view: DataView, offset: number, count: number): readonly boolean[] =>
  Array.from(
    { length: count },
    (_, row) => ((view.getUint8(offset + (row >>> 3)) >> (row & 7)) & 1) === 1,
  );

interface SaveChunk {
  readonly table: EaDbTable;
  readonly recordsOffset: number;
  readonly storedRows: readonly EaDbRow[];
}

interface ScannedSave {
  readonly replaced: Map<string, readonly EaDbRow[]>;
  readonly chunks: Map<string, SaveChunk>;
}

const parseChunk = (
  db: EaDb,
  view: DataView,
  offset: number,
  table: EaDbTable,
): {
  rows: readonly EaDbRow[] | null;
  storedRows: readonly EaDbRow[];
  recordsOffset: number;
  end: number;
} => {
  const truncated = `Save chunk of ${table.name} is truncated`;
  const u32 = (at: number): number => {
    if (at + 4 > view.byteLength) throw new SaveFormatError(truncated);
    return view.getUint32(at, true);
  };
  const rowCount = u32(offset + 12);
  if (u32(offset + 8) !== 8 + rowCount * table.recordSize) {
    throw new SaveFormatError(`Save block length of ${table.name} does not match its rows`);
  }
  const recordsOffset = offset + CHUNK_HEAD_BYTES;
  const poolOffset = recordsOffset + rowCount * table.recordSize + 4;
  const poolLength = u32(poolOffset - 4);
  const bitmapOffset = poolOffset + poolLength + 4;
  const bitmapLength = u32(bitmapOffset - 4);
  const end = bitmapOffset + bitmapLength;
  if (end > view.byteLength) throw new SaveFormatError(truncated);
  if (bitmapLength !== Math.ceil(table.rowCount / 8)) {
    throw new SaveFormatError(`Save row bitmap of ${table.name} does not match fifa.db`);
  }
  const marked = rowBits(view, bitmapOffset, table.rowCount);
  if (rowCount === 0 && !marked.includes(true)) {
    return { rows: null, storedRows: [], recordsOffset, end };
  }
  const poolString = stringReader(
    new DataView(view.buffer, view.byteOffset + poolOffset, poolLength),
  );
  const stringAt = (ref: number): string => {
    if (ref < SAVE_STRING_BASE) return db.stringAt(ref);
    if (ref - SAVE_STRING_BASE >= poolLength) {
      throw new SaveFormatError(`Save string reference is out of range in ${table.name}`);
    }
    return poolString(ref - SAVE_STRING_BASE);
  };
  const records = { ...table, rowCount, recordsOffset };
  const kept = marked.includes(false)
    ? readTable(db, table.name).filter((_, row) => marked[row] === false)
    : [];
  const storedRows = readRecords(view, records, stringAt);
  return { rows: [...kept, ...storedRows], storedRows, recordsOffset, end };
};

/**
 * The tables a save replaces and the position of each save chunk. Chunks are found by scanning
 * 4-byte steps for the tag; a chunk whose table index is unknown or whose directory offset is not
 * its fifa.db table's (the trailing language.db chunk) is skipped.
 */
export const scanCareerSave = (db: EaDb, bytes: Uint8Array): ScannedSave => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const tables = [...db.tables.values()];
  const seen = new Set<string>();
  const replaced = new Map<string, readonly EaDbRow[]>();
  const chunks = new Map<string, SaveChunk>();
  let offset = FILE_HEADER_BYTES;
  while (offset + CHUNK_HEAD_BYTES <= bytes.length) {
    if (view.getUint32(offset, true) !== CHUNK_TAG) {
      offset += 4;
      continue;
    }
    const index = view.getUint32(offset + 4, true);
    const table = tables[index];
    // Not a chunk unless the block also points at its table's directory entry: a stray tag in the
    // padding is skipped instead of rejecting the whole save.
    if (table === undefined || view.getUint32(offset + 16, true) !== table.directoryOffset) {
      offset += 4;
      continue;
    }
    if (seen.has(table.name)) throw new SaveFormatError(`Save holds ${table.name} twice`);
    seen.add(table.name);
    const { rows, storedRows, recordsOffset, end } = parseChunk(db, view, offset, table);
    if (rows !== null) replaced.set(table.name, rows);
    chunks.set(table.name, { table, recordsOffset, storedRows });
    offset = Math.ceil(end / 4) * 4;
  }
  return { replaced, chunks };
};

/** @internal The tables a save replaces; the loader scans once, with scanCareerSave. */
export const parseCareerSave = (db: EaDb, bytes: Uint8Array): CareerSave =>
  scanCareerSave(db, bytes).replaced;

const rowsOf = (db: EaDb, save: CareerSave, name: string): readonly EaDbRow[] =>
  save.get(name) ?? readTable(db, name);

/** Like rowsOf, but none when neither the save nor the database has the table. */
const rowsOrNone = (db: EaDb, save: CareerSave, name: string): readonly EaDbRow[] =>
  save.get(name) ?? (db.tables.has(name) ? readTable(db, name) : []);

/** A table as the career sees it: the save's rows when it replaces the table, otherwise fifa.db's. */
export const effectiveRows: (db: EaDb, save: CareerSave, name: CareerTable) => readonly EaDbRow[] =
  rowsOf;

const gameDate = (gameNumber: number): Date =>
  birthdateToDate(Math.floor(gameNumber / GAME_INDEX_SCALE));

/** The currency the career shows money in: 0 euro, 1 pound, 2 dollar. */
export type CurrencyCode = 0 | 1 | 2;

export const isCurrencyCode = (code: unknown): code is CurrencyCode =>
  code === 0 || code === 1 || code === 2;

const MANAGER_COLUMNS = [
  "team_id",
  "firstname",
  "surname",
  "last_game_number",
  "currency",
  "prestige",
  "upgrade_fin",
] as const;

/**
 * The user team, manager name, currency, date of the last played game (null before the first: a new
 * career stores game number 0), prestige and the level of the club's negotiator (upgrade_fin: the
 * game's staff list names the negotiator for it, and its offer message for that part speaks of "your
 * negotiator"), from team_manager.
 */
export const careerManager = (
  db: EaDb,
  save: CareerSave,
): {
  teamId: number;
  managerName: string;
  currency: CurrencyCode;
  lastGameDate: Date | null;
  prestige: number;
  negotiator: number;
} => {
  const user = rowsOf(db, save, "team_manager").find((row) => row["team_id"] !== -1);
  // The profile and squads saves decrypt and parse like a career save, but have no user team.
  if (user === undefined) throw new SaveFormatError("Save has no user team", "not-career");
  if (!MANAGER_COLUMNS.every((column) => Object.hasOwn(user, column))) {
    throw new SaveFormatError("Database team_manager lacks manager columns");
  }
  const currency = Number(user["currency"]);
  const lastGame = Number(user["last_game_number"]);
  if (!isCurrencyCode(currency))
    throw new SaveFormatError(`Save has unknown currency ${String(currency)}`);
  return {
    currency,
    teamId: Number(user["team_id"]),
    managerName: `${String(user["firstname"])} ${String(user["surname"])}`.trim(),
    lastGameDate: lastGame > 0 ? gameDate(lastGame) : null,
    prestige: Number(user["prestige"]),
    negotiator: Number(user["upgrade_fin"]),
  };
};

/**
 * A career table fifa.db holds empty: the save's rows, else the database's, none when a database lacks
 * the table, as in tests, or without a save. The game's shortlist, the players on loan with their parent
 * clubs, and the experience of the user's squad.
 */
export const careerList = (
  db: EaDb,
  save: CareerSave | undefined,
  name: "career_shortlist" | "career_loaned_list" | "career_player_growth_xp",
): readonly EaDbRow[] => (save === undefined ? [] : rowsOrNone(db, save, name));

/**
 * The position codes of the user team's starting eleven: its teamwrite formation's position1..11 in
 * formations, the save's rows where it replaces either table. None without that row: the formation only
 * breaks best peak ties, so the save still loads, as without a formation.
 */
export const userFormationCodes = (db: EaDb, save: CareerSave): readonly number[] => {
  const { teamId } = careerManager(db, save);
  const team = rowsOrNone(db, save, "teamwrite").find((row) => row["teamid"] === teamId);
  const formation =
    team &&
    rowsOrNone(db, save, "formations").find((row) => row["formationid"] === team["formationid"]);
  return formation === undefined ? [] : startingEleven(formation);
};

/** A formation's starting eleven, its position codes in the game's order. */
const startingEleven = (formation: EaDbRow): readonly number[] =>
  Array.from({ length: STARTING_ELEVEN }, (_, index) =>
    num(formation, `position${String(index + 1)}`),
  );

/**
 * Every distinct starting eleven of the formations (roadmap 98), the first of each in the table's order:
 * fifa.db keeps one formation per team, most of them alike, and names none.
 */
export const formationShapes = (db: EaDb, save: CareerSave): readonly (readonly number[])[] => {
  const shapes = new Map<string, readonly number[]>();
  for (const formation of rowsOrNone(db, save, "formations")) {
    const codes = startingEleven(formation);
    const key = [...codes].sort((one, other) => one - other).join();
    if (!shapes.has(key)) shapes.set(key, codes);
  }
  return [...shapes.values()];
};

/**
 * The season's first match day: the earliest fixture in the save, else the last played game. The game
 * ages players to this day for the whole season (docs: career OVR date research), not to today.
 */
export const seasonStartDate = (db: EaDb, save: CareerSave): Date => {
  const fixtures = save.get("fixtures") ?? [];
  if (fixtures.length === 0) {
    const last = careerManager(db, save).lastGameDate;
    if (last === null) throw new SaveFormatError("Save has neither fixtures nor a played game");
    return last;
  }
  const first = fixtures.reduce((min, row) => Math.min(min, Number(row["game_number"])), Infinity);
  if (!Number.isFinite(first)) throw new SaveFormatError("Save fixtures lack game_number");
  return gameDate(first);
};

/** Players whose contract can be moved to the season's end year to stop its end from looping. */
export interface StuckSeason {
  readonly playerIds: readonly number[];
}

/** An unencrypted save's DATA.BIN and its PARAM.SFO. */
export interface PlainSave {
  readonly dataBin: Uint8Array;
  readonly paramSfo: Uint8Array;
}

const CONTRACT_YEAR = "yearcontractvalidtil";

interface RepairContext {
  readonly endYear: number;
  readonly stuck: boolean;
  readonly chunk: SaveChunk | undefined;
  /** Each candidate's row index among the chunk's stored rows. */
  readonly candidates: ReadonlyMap<number, number>;
}

const repairContext = (
  db: EaDb,
  { replaced, chunks }: ScannedSave,
  retiring: ReadonlySet<number>,
): RepairContext => {
  const { teamId } = careerManager(db, replaced);
  const loans = careerList(db, replaced, "career_loaned_list");
  const loaned = new Set(loans.map((row) => num(row, "playerid")));
  const inUserTeam = (row: EaDbRow): boolean => num(row, "teamid") === teamId;
  /** Whether the row is a player the game can ask the user to renew: his own, and staying in football. */
  const isRenewable = (row: EaDbRow): boolean =>
    inUserTeam(row) && !loaned.has(num(row, "playerid")) && !retiring.has(num(row, "playerid"));
  const team = effectiveRows(db, replaced, "teamplayerlinks").filter(inUserTeam);
  const renewable = team.filter(isRenewable);
  const endYear = seasonStartDate(db, replaced).getUTCFullYear() + 1;
  // The game shows its list of contracts, and hangs when it is empty, only when it counts someone: a
  // player the user lent out, or one of the team who is on loan there or retires (not renewable).
  const counted =
    renewable.length < team.length || loans.some((row) => num(row, "oldteamid") === teamId);
  const stuck =
    counted && renewable.length > 0 && renewable.every((row) => num(row, CONTRACT_YEAR) > endYear);
  const chunk = chunks.get("teamplayerlinks");
  const candidates = new Map(
    (chunk?.storedRows ?? []).flatMap((row, index) =>
      isRenewable(row) ? [[num(row, "playerid"), index] as const] : [],
    ),
  );
  return { endYear, stuck, chunk, candidates };
};

/**
 * The looping season's patchable squad player ids (those who do not retire), or null when the
 * season does not loop. `retiring` holds the player ids who retire after this season.
 */
export const careerStuckSeason = (
  db: EaDb,
  scanned: ScannedSave,
  retiring: ReadonlySet<number>,
): StuckSeason | null => {
  const context = repairContext(db, scanned, retiring);
  return context.stuck ? { playerIds: [...context.candidates.keys()] } : null;
};

/**
 * A plain save whose picked player's contract now ends in the current season, and PARAM.SFO with
 * the save encryption flag cleared. Throws SaveFormatError for a player id that is not a candidate.
 */
export const repairCareerSave = (
  db: EaDb,
  { dataBin, paramSfo }: PlainSave,
  playerId: number,
  retiring: ReadonlySet<number>,
): PlainSave => {
  const scanned = scanCareerSave(db, dataBin);
  const context = repairContext(db, scanned, retiring);
  const index = context.stuck ? context.candidates.get(playerId) : undefined;
  const { chunk } = context;
  if (index === undefined || chunk === undefined) {
    throw new SaveFormatError(`Player ${String(playerId)} cannot be repaired`);
  }
  const record = chunk.recordsOffset + index * chunk.table.recordSize;
  const patched = dataBin.slice();
  const view = new DataView(patched.buffer, patched.byteOffset, patched.byteLength);
  writeField(view, chunk.table, {
    record,
    field: CONTRACT_YEAR,
    value: context.endYear,
  });
  return { dataBin: patched, paramSfo: withoutSaveEncryption(paramSfo) };
};
