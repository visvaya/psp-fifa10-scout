import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { headersForAllPaths } from "./check-deployment.ts";

const HTML = readFileSync("index.html", "utf8");
const UNSUPPORTED_ATTRIBUTE = "data-unsupported-browser";

/** The content of every inline classic script of the page, as the browser hashes it. */
const inlineScripts = HTML.split("<script>")
  .slice(1)
  .map((rest) => rest.slice(0, rest.indexOf("</script>")));

/** Runs the page's inline script in a browser with or without lookbehind and Object.hasOwn. */
const attributeAfterRunning = (
  script: string,
  { lookbehind = true, hasOwn = true } = {},
): string | null => {
  const attributes = new Map<string, string>();
  const documentElement = {
    setAttribute: (name: string, value: string) => attributes.set(name, value),
  };
  class OldRegExp extends RegExp {
    constructor(source: string) {
      if (!lookbehind && source.includes("(?<"))
        throw new SyntaxError("Invalid regular expression");
      super(source);
    }
  }
  vm.runInNewContext(script, {
    document: { documentElement },
    RegExp: OldRegExp,
    Object: hasOwn ? Object : {},
  });
  return attributes.get(UNSUPPORTED_ATTRIBUTE) ?? null;
};

describe("the inline scripts of index.html", () => {
  it("has the one that detects an old browser", () => {
    expect(inlineScripts).toHaveLength(1);
  });

  it("is listed by its hash in the script policy of every response", () => {
    const policy = headersForAllPaths(readFileSync("public/_headers", "utf8"))[
      "content-security-policy"
    ];
    const scriptSources = /script-src ([^;]*)/.exec(policy ?? "")?.[1]?.split(" ") ?? [];
    for (const script of inlineScripts) {
      const hash = createHash("sha256").update(script).digest("base64");
      expect(scriptSources).toContain(`'sha256-${hash}'`);
    }
  });

  it("uses only syntax that every browser able to load modules parses", () => {
    // A script a browser cannot parse does nothing, and Edge 18 or Safari 11 lack even `catch {`.
    for (const script of inlineScripts) {
      expect(script).not.toMatch(/=>|\?\.|\?\?|`|\b(?:let|const|class)\b|catch\s*\{/);
    }
  });

  it("marks the page when the browser lacks lookbehind or Object.hasOwn", () => {
    const [script = ""] = inlineScripts;
    expect(attributeAfterRunning(script, { lookbehind: false })).toBe("");
    expect(attributeAfterRunning(script, { hasOwn: false })).toBe("");
    expect(attributeAfterRunning(script)).toBeNull();
  });
});

describe("the page's colours", () => {
  it("names the green top bar as the theme colour in both themes", () => {
    const themes = [
      ...HTML.matchAll(
        /<meta\s+name="theme-color"\s+content="([^"]+)"\s+media="\(prefers-color-scheme: (\w+)\)"/gu,
      ),
    ].map(([, content = "", scheme = ""]) => [scheme, content]);
    expect(themes).toEqual([
      ["light", "#125c36"],
      ["dark", "#125c36"],
    ]);
  });

  it("gives the manifest the page and bar colours", () => {
    const manifest: unknown = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8"));
    expect(manifest).toMatchObject({ background_color: "#eff3ee", theme_color: "#125c36" });
  });
});

describe("the old-browser notice of index.html", () => {
  it("stands outside the app root, so it does not depend on the app", () => {
    const notice = /<[a-z]+ [^>]*class="old-browser"[^>]*>/.exec(HTML);
    expect(notice?.[0]).toContain('role="status"');
    expect(notice?.index).toBeLessThan(HTML.indexOf('<div id="root">'));
  });
});
