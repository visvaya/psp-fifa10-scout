import { describe, expect, it } from "vitest";
import { parseEaDb, readTable, writeField } from "./ea-db.ts";
import { buildEaDb } from "./test-support/synthetic-ea-db.ts";
import type { TableSpec } from "./test-support/synthetic-ea-db.ts";

// Eight 9-bit fields: their starts fall on every bit offset modulo 8 (0, 1, ..., 7).
const ALIGNED: TableSpec = {
  name: "aligned",
  bits: Array.from({ length: 8 }, (_, index) => ({
    name: `f${String(index)}`,
    lo: 10,
    hi: 500,
  })),
  rows: [{ area: Array<number>(12).fill(0xff) }],
};

// A 7-bit field then a 31-bit field whose bits start 7 bits into a byte and span 5 bytes.
const LARGE: TableSpec = {
  name: "large",
  bits: [
    { name: "low", lo: 0, hi: 127 },
    { name: "wide", lo: 0, hi: 0x7fffffff },
  ],
  rows: [{ area: Array<number>(8).fill(0) }],
};

// A u32 word, a string and a 32-bit bit field followed by a 1-bit flag.
const MIXED: TableSpec = {
  name: "mixed",
  u32: ["word"],
  strings: ["label"],
  bits: [
    { name: "big", lo: 0, hi: -1 },
    { name: "flag", lo: 0, hi: 1 },
  ],
  rows: [{ u32: [7], strings: ["x"], area: [0x97, 0x39, 0x02, 0x00, 0x80, 0, 0, 0] }],
};

const WRITER_DB = buildEaDb([ALIGNED, LARGE, MIXED]);

const tableOf = (name: string) => {
  const table = parseEaDb(WRITER_DB).tables.get(name);
  if (table === undefined) throw new Error(`missing ${name}`);
  return table;
};

describe("writeField", () => {
  it("writes bit fields back to front at every bit alignment without touching neighbours", () => {
    const db = parseEaDb(WRITER_DB);
    const row = readTable(db, "aligned")[0];
    const table = tableOf("aligned");
    if (row === undefined) throw new Error("missing aligned row");
    for (let index = 0; index < 8; index += 1) {
      const field = `f${String(index)}`;
      const value = 100 + index * 37;
      const bytes = WRITER_DB.slice();
      writeField(new DataView(bytes.buffer), table, {
        record: table.recordsOffset,
        field,
        value,
      });
      const after = readTable(parseEaDb(bytes), "aligned")[0];
      expect(after?.[field]).toBe(value);
      const changed = Object.fromEntries(
        Object.entries(after ?? {}).filter(([name]) => name !== field),
      );
      const neighbours = Object.fromEntries(Object.entries(row).filter(([name]) => name !== field));
      expect(changed).toEqual(neighbours);
    }
  });

  it("round trips a 31-bit field that spans five bytes at the last bit offset", () => {
    const table = tableOf("large");
    const bytes = WRITER_DB.slice();
    const view = new DataView(bytes.buffer);
    writeField(view, table, { record: table.recordsOffset, field: "low", value: 42 });
    writeField(view, table, { record: table.recordsOffset, field: "wide", value: 0x12345678 });
    expect(readTable(parseEaDb(bytes), "large")).toEqual([{ low: 42, wide: 0x12345678 }]);
  });

  it("round trips a 32-bit bit field as a little-endian word", () => {
    const table = tableOf("mixed");
    const bytes = WRITER_DB.slice();
    const view = new DataView(bytes.buffer);
    writeField(view, table, { record: table.recordsOffset, field: "big", value: 0x01020304 });
    expect(bytes[table.recordsOffset + 8]).toBe(4);
    expect(bytes[table.recordsOffset + 9]).toBe(3);
    expect(bytes[table.recordsOffset + 10]).toBe(2);
    expect(bytes[table.recordsOffset + 11]).toBe(1);
    expect(readTable(parseEaDb(bytes), "mixed")[0]).toMatchObject({
      big: 0x01020304,
      flag: 1,
    });
  });

  it("writes u32 word fields and rejects strings", () => {
    const mixed = tableOf("mixed");
    const bytes = WRITER_DB.slice();
    const view = new DataView(bytes.buffer);
    writeField(view, mixed, {
      record: mixed.recordsOffset,
      field: "word",
      value: 0x89abcdef,
    });
    expect(readTable(parseEaDb(bytes), "mixed")[0]?.["word"]).toBe(0x89abcdef);
    expect(() =>
      writeField(view, mixed, { record: mixed.recordsOffset, field: "flag", value: 1 }),
    ).not.toThrow();
    expect(() =>
      writeField(view, mixed, { record: mixed.recordsOffset, field: "label", value: 1 }),
    ).toThrow(/no number/);
  });

  it("rejects a record position outside the view for every field kind", () => {
    const view = new DataView(WRITER_DB.slice().buffer);
    const record = view.byteLength;
    for (const [table, field, value] of [
      [tableOf("aligned"), "f0", 10],
      [tableOf("large"), "wide", 1],
      [tableOf("mixed"), "big", 1],
      [tableOf("mixed"), "word", 1],
    ] as const) {
      expect(() => writeField(view, table, { record, field, value })).toThrow(/out of range/);
    }
  });

  it("rejects values outside a field's range or not an integer", () => {
    const aligned = tableOf("aligned");
    const view = new DataView(WRITER_DB.slice().buffer);
    for (const value of [9, 501, 12.5]) {
      expect(() =>
        writeField(view, aligned, { record: aligned.recordsOffset, field: "f0", value }),
      ).toThrow(/out of range/);
    }
    const mixed = tableOf("mixed");
    expect(() =>
      writeField(view, mixed, { record: mixed.recordsOffset, field: "word", value: -1 }),
    ).toThrow(/out of range/);
    expect(() =>
      writeField(view, mixed, { record: mixed.recordsOffset, field: "missing", value: 1 }),
    ).toThrow(/has no field/);
  });
});
