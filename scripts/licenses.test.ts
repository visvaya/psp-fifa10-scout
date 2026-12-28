import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8").replaceAll("\r\n", "\n");

describe("the third-party notices", () => {
  it.each(["THIRD-PARTY-NOTICES.md", "public/licenses.txt"])(
    "%s holds the font's whole licence and the icons' notice",
    (path) => {
      const notices = read(path);
      const font = read("node_modules/@fontsource-variable/sofia-sans/LICENSE").trim();
      expect(notices).toContain(font);
      expect(notices).toContain("Copyright (c) 2023 Phosphor Icons");
    },
  );
});
