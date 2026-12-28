import { describe, expect, it } from "vitest";
import { initialScoutState, scoutReducer } from "./scout-state.ts";
import type { ScoutState } from "./scout-state.ts";
import { TEST_CAREER, testPlayer } from "./test-support/player-fixtures.ts";

const PLAYERS = [testPlayer({ id: 1 })];

const loadStarted = (requestId: number, restored = false) => ({
  type: "load-started" as const,
  requestId,
  ...(restored ? { restored: true as const } : {}),
});

const succeed = (
  state: ScoutState,
  requestId: number,
  myTeamId: number | null,
  career: ScoutState["career"] = null,
) =>
  scoutReducer(state, {
    type: "load-succeeded",
    requestId,
    players: PLAYERS,
    myTeamId,
    career,
    curves: new Map(),
    languages: {},
    attachedLanguage: null,
  });

const CAREER = { ...TEST_CAREER, formationCodes: [0], formations: [[0]] };

const withCareer = () => succeed(scoutReducer(initialScoutState, loadStarted(1)), 1, 5, CAREER);

const withPlayers = () => succeed(scoutReducer(initialScoutState, loadStarted(1)), 1, null);

/** The players loaded again, with this club and career. */
const reloaded = (myTeamId: number | null, career: ScoutState["career"] = null) =>
  succeed(scoutReducer(withPlayers(), loadStarted(2)), 2, myTeamId, career);

const changeView = (state: ScoutState, view: ScoutState["view"]) =>
  scoutReducer(state, { type: "view-changed", view }).view;

describe("the view a state can show", () => {
  it("starts on the files view and shows only it before players load", () => {
    expect(initialScoutState.view).toBe("start");
    for (const view of ["start", "list", "notes", "watchlist", "club"] as const)
      expect(changeView(initialScoutState, view)).toBe("start");
  });

  it("shows every player view once players load, and the club only with a career that has formations", () => {
    const players = withPlayers();
    for (const view of ["start", "list", "notes", "watchlist"] as const)
      expect(changeView(players, view)).toBe(view);
    expect(changeView(players, "club")).toBe("list");
    expect(changeView(reloaded(5), "club")).toBe("list");
    expect(changeView(reloaded(null, CAREER), "club")).toBe("list");
    expect(changeView(reloaded(5, TEST_CAREER), "club")).toBe("list");
    expect(changeView(withCareer(), "club")).toBe("club");
  });
});

describe("changing the view", () => {
  it("switches to the chosen view and closes an open card", () => {
    const state = scoutReducer(withPlayers(), { type: "player-opened", id: 1 });
    expect(state.openPlayerId).toBe(1);
    const changed = scoutReducer(state, { type: "view-changed", view: "notes" });
    expect(changed).toMatchObject({ view: "notes", openPlayerId: null });
    expect(changeView(withCareer(), "club")).toBe("club");
  });

  it("falls back to the start view without players and to the list for the club without a career", () => {
    const noPlayers = scoutReducer(initialScoutState, { type: "view-changed", view: "notes" });
    expect(noPlayers.view).toBe("start");
    const noCareer = scoutReducer(withPlayers(), { type: "view-changed", view: "club" });
    expect(noCareer.view).toBe("list");
  });

  it("falls back to the list when a new game takes away the career shown in the club view", () => {
    const club = scoutReducer(withCareer(), { type: "view-changed", view: "club" });
    expect(club.view).toBe("club");
    const loaded = succeed(scoutReducer(club, loadStarted(2)), 2, null);
    expect(loaded.view).toBe("list");
    // A career with formations in the loaded game keeps the club view; the stored game opens the list.
    const again = succeed(scoutReducer(club, loadStarted(3)), 3, 5, CAREER);
    expect(again.view).toBe("club");
    const noFormations = succeed(scoutReducer(club, loadStarted(4)), 4, 5, TEST_CAREER);
    expect(noFormations.view).toBe("list");
    const restored = succeed(scoutReducer(club, loadStarted(5, true)), 5, 5, CAREER);
    expect(restored.view).toBe("list");
  });
});
