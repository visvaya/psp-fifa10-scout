import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { initialScoutState } from "../logic/scout-state.ts";
import type { ScoutState } from "../logic/scout-state.ts";
import { StartScreen } from "./start-screen.tsx";

// It reads the page's own description, which a test has none of.
vi.mock("./about.tsx", () => ({ About: () => null }));

const markup = (state: Partial<ScoutState>) =>
  renderToStaticMarkup(
    <StartScreen
      state={{ ...initialScoutState, ...state }}
      ready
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

describe("a career save the shown players do not use", () => {
  it("says before any game that it waits for one", () => {
    // In the status a screen reader announces.
    expect(markup({ unusedSave: true })).toContain(
      '<output class="status">Zapis czeka na plik gry.</output>',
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
