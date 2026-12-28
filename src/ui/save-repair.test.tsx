import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { initialScoutState } from "../logic/scout-state.ts";
import type { ScoutState } from "../logic/scout-state.ts";
import { TEST_CAREER, testPlayer } from "../logic/test-support/player-fixtures.ts";
import { SaveRepair } from "./save-repair.tsx";

const STUCK = { ...TEST_CAREER, stuckSeason: { playerIds: [1, 2, 3] } };
const SAVE = { dataBin: Uint8Array.of(1), paramSfo: Uint8Array.of(2) };

const repairHtml = (state: Partial<ScoutState>) =>
  renderToStaticMarkup(
    <SaveRepair
      state={{
        ...initialScoutState,
        players: [],
        career: STUCK,
        ...state,
      }}
      onRepair={() => undefined}
    />,
  );

const optionsOf = (html: string): readonly (readonly [string, string])[] =>
  [...html.matchAll(/<option[^>]*value="([^"]*)"[^>]*>([^<]*)<\/option>/gu)].map(
    (match) => [match[1] ?? "", match[2] ?? ""] as const,
  );

describe("the repair of a stuck season", () => {
  it("is absent when the season is not stuck or a load runs", () => {
    expect(repairHtml({ career: TEST_CAREER })).toBe("");
    expect(
      repairHtml({
        career: STUCK,
        loading: { requestId: 1, phase: "save", restored: false },
      }),
    ).toBe("");
  });

  it("says when the save holds no candidate player", () => {
    const html = repairHtml({
      career: { ...TEST_CAREER, stuckSeason: { playerIds: [] } },
    });
    expect(html).toContain(
      "Narzędzie nie znalazło w\u00a0zapisie zawodnika, któremu może skrócić kontrakt.",
    );
    expect(html).not.toContain("<select");
  });

  it("lists the candidate players by OVR and Polish name, with their contract end", () => {
    const html = repairHtml({
      players: [
        testPlayer({ id: 1, name: "Żbik", overall: 70, contractEndYear: 2012 }),
        testPlayer({ id: 2, name: "Adam", overall: 70, contractEndYear: null }),
        testPlayer({ id: 3, name: "Łukasz", overall: 60, contractEndYear: 2011 }),
        testPlayer({ id: 4, name: "Obcy", overall: 50, contractEndYear: 2010 }),
      ],
    });
    expect(html).toContain('<label for="repair-player">Zawodnik, któremu skrócić kontrakt</label>');
    expect(optionsOf(html)).toEqual([
      ["", "Wybierz zawodnika"],
      ["3", "Łukasz, OVR 60, kontrakt do 2011"],
      ["2", "Adam, OVR 70"],
      ["1", "Żbik, OVR 70, kontrakt do 2012"],
    ]);
  });

  it("keeps an empty status output before a player is picked", () => {
    const html = repairHtml({});
    expect(html).toContain('<output class="status"></output>');
    expect(html).not.toContain("Przygotowuję poprawiony zapis");
  });

  it("shows that the repair is being built", () => {
    const html = repairHtml({ repair: { playerId: 3, status: "building" } });
    expect(html).toContain('<output class="status">Przygotowuję poprawiony zapis…</output>');
    expect(html).not.toContain("Pobierz poprawiony DATA.BIN");
  });

  it("shows the ready save, its downloads, the steps and the questions", () => {
    const html = repairHtml({
      players: [testPlayer({ id: 7, name: "Paweł Brożek", overall: 71 })],
      career: { ...TEST_CAREER, stuckSeason: { playerIds: [7] } },
      repair: { playerId: 7, status: "ready", save: SAVE },
    });
    expect(html).toContain('class="msg warn"');
    expect(html).toContain('<output class="status state">');
    expect(html).toContain("Poprawiony zapis jest gotowy: Paweł Brożek, kontrakt do 2010.");
    expect(html).toContain(">Pobierz poprawiony DATA.BIN</button>");
    expect(html).toContain(">Pobierz poprawiony PARAM.SFO</button>");
    expect(html).toContain("<h5>Jak wgrać poprawiony zapis</h5>");
    expect(html).toContain(
      "<li>Zrób kopię folderu zapisu, zwykle PSP/SAVEDATA/ULES01328081 (iPhone: Pliki, folder PPSSPP; komputer: folder PPSSPP w\u00a0Dokumentach). Dzięki niej wrócisz do poprzedniego stanu.</li>",
    );
    expect(html).toContain("<summary>Pytania o\u00a0poprawiony zapis</summary>");
    expect(html).toContain("<dt>Co się zmienia?</dt>");
    expect(html).toContain("<dd>Nie jest to potwierdzone. Narzędzie obsługuje PPSSPP.</dd>");
  });

  it("shows a failed repair as an alert", () => {
    const html = repairHtml({ repair: { playerId: 3, status: "failed" } });
    expect(html).toContain('class="msg bad"');
    expect(html).toContain('role="alert"');
    expect(html).toContain(
      "Nie udało się przygotować poprawionego zapisu. Wybierz innego zawodnika albo wczytaj zapis jeszcze raz.",
    );
    expect(html).not.toContain("Pobierz poprawiony DATA.BIN");
  });
});
