// The pinned columns of the phone table in the stored preferences: parsed like the column overrides,
// old records read as none.
import { describe, expect, it } from "vitest";
import { DEFAULT_SORT } from "./scout-state.ts";
import { createScoutStore, memoryBackend, SCHEMA_VERSION } from "./scout-store.ts";

/** The preferences loaded from a record holding these entries beside the filters and the sort. */
const loadWith = async (entries: Readonly<Record<string, unknown>>) => {
  const backend = memoryBackend();
  await backend.set("preferences", {
    schemaVersion: SCHEMA_VERSION.preferences,
    value: { filters: {}, sort: DEFAULT_SORT, ...entries },
  });
  return (await createScoutStore(backend).load()).preferences;
};

describe("stored pinned columns", () => {
  it("loads the known pins in their order, the rest dropped", async () => {
    const loaded = await loadWith({ pinnedColumns: ["overall", "name", "x", 7, "age"] });
    expect(loaded?.pinnedColumns).toEqual(["overall", "age"]);
  });

  it("keeps the newest two and reads old or malformed records as none", async () => {
    expect((await loadWith({ pinnedColumns: ["overall", "age", "peak"] }))?.pinnedColumns).toEqual([
      "age",
      "peak",
    ]);
    expect(await loadWith({})).not.toHaveProperty("pinnedColumns");
    const malformed = await Promise.all(
      [null, "overall", { overall: true }, [1, "x"]].map((pinnedColumns) =>
        loadWith({ pinnedColumns }),
      ),
    );
    for (const loaded of malformed) expect(loaded).not.toHaveProperty("pinnedColumns");
  });
});
