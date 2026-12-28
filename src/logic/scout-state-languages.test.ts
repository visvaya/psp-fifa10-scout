import { describe, expect, it } from "vitest";
import { initialScoutState, scoutReducer } from "./scout-state.ts";
import type { ScoutState } from "./scout-state.ts";
import type { GameNames } from "./game-names.ts";
import { testPlayer } from "./test-support/player-fixtures.ts";

const loading = (): ScoutState =>
  scoutReducer(initialScoutState, { type: "load-started", requestId: 1 });

const KNOWN: GameNames = {
  teams: { 1: "Klub" },
  leagues: { 2: "Liga" },
  countries: { 37: "Polska" },
  positions: { 0: "BR" },
  positionNames: { 0: "Bramkarz" },
};

const ATTACHED: GameNames = {
  teams: { 5: "Nowy" },
  leagues: {},
  countries: {},
  positions: { 0: "B", 1: "SW" },
  positionNames: {},
};

const succeeded = (languages: Record<string, GameNames>, attachedLanguage: string | null) =>
  ({
    type: "load-succeeded",
    requestId: 1,
    players: [testPlayer()],
    myTeamId: null,
    career: null,
    curves: new Map(),
    languages,
    attachedLanguage,
  }) as const;

describe("laying an attached language over the known names", () => {
  it("merges each field and keeps the names the attached file lacks", () => {
    const known = scoutReducer(loading(), {
      type: "languages-restored",
      languages: { pol_pl: KNOWN },
    });
    const loaded = scoutReducer(known, succeeded({ pol_pl: ATTACHED }, "pol_pl"));
    expect(loaded.languages["pol_pl"]).toEqual({
      teams: { 1: "Klub", 5: "Nowy" },
      leagues: { 2: "Liga" },
      countries: { 37: "Polska" },
      positions: { 0: "B", 1: "SW" },
      positionNames: { 0: "Bramkarz" },
    });
  });

  it("replaces the names with those of another game's disc", () => {
    const known = scoutReducer(loading(), {
      type: "languages-restored",
      languages: { pol_pl: KNOWN, eng_us: KNOWN },
    });
    const loaded = scoutReducer(known, succeeded({ pol_pl: ATTACHED }, null));
    expect(loaded.languages).toEqual({ pol_pl: ATTACHED, eng_us: KNOWN });
  });
});
