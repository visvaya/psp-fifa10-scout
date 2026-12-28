import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { initialScoutState } from "../logic/scout-state.ts";
import type { ScoutError, ScoutState } from "../logic/scout-state.ts";
import { StartScreen } from "./start-screen.tsx";
import { LOAD_TEXT } from "./text-loading.ts";

// It reads the page's own description, which a test has none of.
vi.mock("./about.tsx", () => ({ About: () => null }));

const markup = (state: Partial<ScoutState>, ready = true) =>
  renderToStaticMarkup(
    <StartScreen
      state={{ ...initialScoutState, ...state }}
      ready={ready}
      language={null}
      onGame={() => undefined}
      onSave={() => undefined}
      onForgetSave={() => undefined}
      onDownloadSave={() => undefined}
      onRepair={() => undefined}
      onLocale={() => undefined}
      dispatch={() => undefined}
      offline
    />,
  );

describe("the first run", () => {
  it("shows the three cards in order with the game first and no language card", () => {
    const html = markup({});
    expect(html).toContain("Wczytaj pliki");
    const game = html.indexOf("Plik gry");
    const save = html.indexOf("Zapis kariery");
    const app = html.indexOf("Aplikacja");
    expect(game).toBeGreaterThan(-1);
    expect(save).toBeGreaterThan(game);
    expect(app).toBeGreaterThan(save);
    expect(html).not.toContain("Język i\u00a0waluta");
    expect(html).not.toContain("Pokaż zawodników");
  });

  it("shows the language and currency card and the way to the list once a game loads", () => {
    const html = markup({ players: [] });
    expect(html).toContain("Język i\u00a0waluta");
    expect(html).toContain("Pokaż zawodników (0)");
    expect(html).not.toContain("Wczytaj pliki");
  });

  it("says it is preparing the app while the store and worker open", () => {
    expect(markup({}, false)).toContain("Przygotowuję aplikację…");
  });
});

const KINDS = ["wrong-game", "wrong-file", "not-career", "damaged", "unexpected"] as const;
const ERRORS: readonly ScoutError[] = [
  ...KINDS.map((kind) => ({ stage: "game", kind }) as const),
  ...KINDS.map((kind) => ({ stage: "save", kind }) as const),
  { stage: "save", kind: "save-mismatch" },
  { stage: "save", kind: "missing-file" },
  ...(["wrong-file", "damaged", "unexpected"] as const).map(
    (kind) => ({ stage: "locale", kind }) as const,
  ),
  { stage: "locale", kind: "missing-file" },
];

describe("the load errors", () => {
  it.each(ERRORS)("shows $kind at $stage in a message box", (error) => {
    const html = markup({ players: [], error });
    expect(html).toContain(LOAD_TEXT.error(error));
    expect(html).toContain('role="alert"');
    expect(html).toContain(error.kind === "save-mismatch" ? 'class="msg warn"' : 'class="msg bad"');
  });
});

describe("loading", () => {
  it("shows the phase with an indeterminate progress bar", () => {
    const html = markup({ loading: { requestId: 1, phase: "game", restored: false } });
    expect(html).toContain("Czytam plik gry…");
    const bar = html.match(/<progress[^>]*>/u)?.[0] ?? "";
    expect(bar).toContain('aria-label="Czytam plik gry…"');
    expect(bar).not.toContain("value=");
    expect(bar).not.toContain("max=");
  });
});

describe("a career save the shown players do not use", () => {
  it("says before any game that it waits for one, in the always-mounted status only", () => {
    expect(markup({})).toContain('<output class="status"></output>');
    const html = markup({ unusedSave: true });
    // The status a screen reader announces stays in the tree; the visible box repeats it for sight.
    expect(html).toContain(
      '<output class="status visually-hidden">Zapis czeka na plik gry.</output>',
    );
    expect(html).toMatch(
      /<span aria-hidden="true"><span class="msg">[\s\S]*Zapis czeka na plik gry\./u,
    );
    expect(markup({})).not.toContain("Zapis czeka");
    expect(markup({ unusedSave: true, players: [] })).not.toContain("Zapis czeka");
  });

  it("can be removed, but not downloaded as the save in use", () => {
    const html = markup({ unusedSave: true, players: [] });
    expect(html).toContain("Usuń zapis kariery");
    expect(html).not.toContain("Pobierz DATA.BIN");
    expect(markup({ players: [] })).not.toContain("Usuń zapis kariery");
  });
});
