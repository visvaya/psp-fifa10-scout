import { describe, expect, it } from "vitest";
import { parseCareerSave } from "../data/career-save.ts";
import { parseEaDb } from "../data/ea-db.ts";
import { buildPlayers } from "./players.ts";
import type { Player } from "./players.ts";
import { BENCH_POSITION_FROM } from "./offer.ts";
import { elevenNameOf, NO_ROLES, OUTSIDE_ELEVEN, playerRoles, roleNameOf } from "./roles.ts";
import { attributes, playerRow, table, testPlayer } from "./test-support/player-fixtures.ts";
import { buildPlainSave, buildScoutDb, SCOUT_USER_TEAM_ID } from "./test-support/scout-db.ts";

/** GK, CB and ST. */
const FORMATION = [0, 5, 30];
const BENCH = 33;

/** OVRs (or peaks) of 40 at every code but the goalkeeper's, the centre-back's and the striker's. */
const atCodes = (gk: number, cb: number, st: number): readonly number[] =>
  Array.from({ length: 32 }, (_, code) => ({ 0: gk, 5: cb, 30: st })[code] ?? 40);

/** A player with OVRs and peaks at GK, CB and ST. */
const member = (
  id: number,
  [gk, cb, st]: readonly [number, number, number],
  extra: Partial<Player> = {},
) =>
  testPlayer({ id, overallByCode: atCodes(gk, cb, st), peakByCode: atCodes(gk, cb, st), ...extra });

/** Three players placed in the eleven, one at each slot. */
const [KEEPER, STOPPER, STRIKER] = [
  member(1, [70, 40, 40], { positionCode: 0 }),
  member(2, [40, 70, 40]),
  member(3, [40, 40, 70]),
];
const PLACED_SHEET: readonly (readonly [number, number])[] = [
  [1, 0],
  [2, 5],
  [3, 30],
];

const rolesOf = (squad: readonly Player[], bench: readonly number[], formation = FORMATION) =>
  playerRoles(
    [KEEPER, STOPPER, STRIKER, ...squad],
    new Map([...PLACED_SHEET, ...bench.map((id) => [id, BENCH] as const)]),
    formation,
  );

describe("playerRoles in the club", () => {
  it("makes a placed player 1. at his slot and a benched one his best number", () => {
    const backup = member(4, [40, 70, 50]);
    const centreBack = member(5, [40, 65, 40]);
    const roles = rolesOf([backup, centreBack], [4, 5]);
    expect(roles(KEEPER).roleName).toBe("1. GK");
    expect(roles(STRIKER).roleName).toBe("1. ST");
    // 2. at CB and ST alike; CB, where his OVR is higher.
    expect(roles(backup).roleName).toBe("2. CB");
    expect(roles(centreBack).roleName).toBe("3. CB");
  });

  it("puts the lower id first when two benched players tie at a code", () => {
    const [first, second] = [member(10, [30, 70, 30]), member(11, [30, 70, 30])];
    const roles = rolesOf([second, first], [10, 11]);
    expect(roles(first).roleName).toBe("2. CB");
    expect(roles(second).roleName).toBe("3. CB");
  });

  it("sorts the role by its number, then by the slot's place in the formation", () => {
    const [keeper, striker] = [
      member(4, [60, 30, 30], { positionCode: 0 }),
      member(5, [30, 30, 60]),
    ];
    const roles = rolesOf([keeper, striker], [4, 5]);
    const values = [roles(STRIKER), roles(striker), roles(keeper), roles(KEEPER)].map(
      (fields) => fields.role ?? 0,
    );
    expect([...values].sort((a, b) => a - b)).toEqual([
      roles(KEEPER).role,
      roles(STRIKER).role,
      roles(keeper).role,
      roles(striker).role,
    ]);
  });

  it("queues a goalkeeper only at GK slots and an outfield player only at outfield ones", () => {
    // The club has one keeper; each reserve rates best at the other kind of slot.
    const outfield = member(4, [65, 30, 30]);
    const keeper = member(5, [50, 75, 75], { positionCode: 0 });
    const roles = rolesOf([outfield, keeper], [4, 5]);
    expect(roles(outfield).roleName).toBe("2. CB");
    expect(roles(keeper).roleName).toBe("2. GK");
    const outsideKeeper = member(20, [60, 99, 99], { positionCode: 0, clubId: 241 });
    expect(roles(outsideKeeper).targetName).toBe("2. GK");
    expect(roles(member(21, [99, 30, 30], { clubId: 241 })).targetName).toBe(null);
  });

  it("gives no target to his own players and no role to anyone without a formation", () => {
    const backup = member(4, [60, 70, 50]);
    expect(rolesOf([backup], [4])(backup)).toMatchObject({ target: null, peakTarget: null });
    expect(rolesOf([backup], [4], [])(backup)).toEqual(NO_ROLES);
    expect(rolesOf([], [], [])(member(9, [99, 99, 99]))).toEqual(NO_ROLES);
  });
});

// Owner, 2026-11-14 (roadmap 119 (a), (b)).
describe("playerRoles: numbers from 6 on and the best eleven", () => {
  it("gathers the numbers from 6 on into one, named 6.+", () => {
    const bench = [4, 5, 6, 7, 8, 9].map((id) => member(id, [30, 70 - id, 30]));
    const roles = rolesOf(bench, [4, 5, 6, 7, 8, 9]);
    expect(bench.map((player) => roles(player).roleName)).toEqual([
      "2. CB",
      "3. CB",
      "4. CB",
      "5. CB",
      "6.+ CB",
      "6.+ CB",
    ]);
    expect(roles(bench[4] ?? KEEPER).role).toBe(roles(bench[5] ?? KEEPER).role);
  });

  it("places each club player in the best eleven of the formation, or outside it", () => {
    // The placed centre-back is worse at CB than the benched one, who takes his slot in the best eleven.
    const better = member(4, [40, 75, 40]);
    const roles = rolesOf([better], [4]);
    expect(elevenNameOf(roles(better).bestEleven, String)).toBe("5");
    expect(roles(STOPPER).bestEleven).toBe(OUTSIDE_ELEVEN);
    expect(elevenNameOf(roles(KEEPER).bestEleven, String)).toBe("0");
    expect(elevenNameOf(OUTSIDE_ELEVEN, String)).toBeNull();
    // Slots sort in the formation's order, the players outside the eleven after them.
    const values = [KEEPER, better, STRIKER, STOPPER].map(
      (player) => roles(player).bestEleven ?? 0,
    );
    expect(values).toEqual([...values].sort((one, other) => one - other));
  });
});

describe("playerRoles outside the club", () => {
  it("targets the slot where he would be first or second, today and at the peak", () => {
    const roles = rolesOf([], []);
    const striker = member(20, [40, 40, 80], { clubId: 241, peakByCode: atCodes(40, 40, 65) });
    expect(roles(striker)).toMatchObject({
      role: null,
      squadState: null,
      targetName: "1. ST",
      peakTargetName: "2. ST",
    });
  });

  it("puts him behind a club player of the same value and shows no target past 2.", () => {
    const roles = rolesOf([member(4, [40, 40, 70])], [4]);
    expect(roles(member(20, [40, 40, 70], { clubId: 241 })).targetName).toBe(null);
    expect(roles(member(21, [40, 40, 71], { clubId: 241 })).targetName).toBe("1. ST");
  });

  it("names a target in the game language", () => {
    const value = rolesOf([], [])(member(20, [40, 40, 80])).target;
    expect(roleNameOf(value, (code) => (code === 30 ? "N" : "?"))).toBe("1. N");
    expect(roleNameOf(null, () => "N")).toBe(null);
  });
});

/** The state of a club player with these fields whose role has this number, behind better strikers. */
const squadStateOf = (extra: Partial<Player>, roleNumber: number) => {
  const player = member(4, [30, 30, 60], extra);
  const ahead = Array.from({ length: roleNumber - 1 }, (_, index) =>
    member(5 + index, [40, 40, 70]),
  );
  const [first, ...bench] = [...ahead, player].map(({ id }) => id);
  const sheet = [
    [1, 0],
    [2, 5],
    [first ?? 0, 30],
    ...bench.map((id) => [id, BENCH] as const),
  ] as const;
  const { roleName, squadState } = playerRoles(
    [KEEPER, STOPPER, ...ahead, player],
    new Map(sheet),
    FORMATION,
  )(player);
  expect(roleName).toBe(`${String(roleNumber)}. ST`);
  return squadState;
};

describe("a club player's state", () => {
  const youngster = { age: 20, peakGain: 6, overallByAge: [60, 62] };
  const veteran = { age: 31, peakGain: 0, overallByAge: [70, 68] };

  it("takes the first rule that matches, retirement and the contract first", () => {
    expect(squadStateOf({ retiring: true, contractYearsLeft: 1 }, 1)).toBe("retiring");
    expect(squadStateOf({ contractYearsLeft: 1, ...youngster }, 3)).toBe("contractEnding");
    expect(squadStateOf({ contractYearsLeft: 0, ...youngster }, 3)).toBe("contractEnding");
    expect(squadStateOf({ contractYearsLeft: -1, ...youngster }, 3)).toBe("contractEnding");
    expect(squadStateOf({ contractYearsLeft: 2, ...youngster }, 3)).not.toBe("contractEnding");
    expect(squadStateOf({ contractYearsLeft: null, ...youngster }, 3)).not.toBe("contractEnding");
  });

  it("loans a youngster out and sells a declining player from 3. down", () => {
    expect(squadStateOf(youngster, 3)).toBe("toLoan");
    expect(squadStateOf(youngster, 2)).toBe("toDevelop");
    expect(squadStateOf(veteran, 3)).toBe("toSell");
    expect(squadStateOf(veteran, 2)).toBe("declining");
  });

  it("develops a player up to 21 with at least 5 to grow", () => {
    const of21 = { ...youngster, age: 21 };
    expect(squadStateOf({ ...of21, peakGain: 5 }, 1)).toBe("toDevelop");
    expect(squadStateOf({ ...of21, peakGain: 4 }, 1)).toBe("growing");
  });

  it("never loans out or sells a player on loan to the club", () => {
    const loanedIn = { loanedFromId: 241, contractYearsLeft: null };
    expect(squadStateOf({ ...youngster, ...loanedIn }, 3)).toBe("toDevelop");
    expect(squadStateOf({ ...veteran, ...loanedIn }, 3)).toBe("declining");
  });

  it("calls a player at his peak developed and the rest growing", () => {
    expect(squadStateOf({ age: 27, peakGain: 0, overallByAge: [70, 70] }, 1)).toBe("developed");
    expect(squadStateOf({ age: 22, peakGain: 6, overallByAge: [60, 62] }, 1)).toBe("growing");
  });

  it("gives a club player his state with his role", () => {
    const veteranBackup = member(4, [30, 30, 69], veteran);
    const roles = rolesOf([member(5, [40, 40, 70]), veteranBackup], [4, 5]);
    expect(roles(veteranBackup)).toMatchObject({ roleName: "3. ST", squadState: "toSell" });
  });
});

describe("buildPlayers with roles", () => {
  it("puts the weaker player placed at a code first and the stronger one on the bench behind him", () => {
    const weaker = playerRow({
      playerid: 7,
      firstname: "Słabszy",
      surname: "Bramkarz",
      preferredposition1: 0,
      ...attributes(45),
    });
    const stronger = playerRow({
      playerid: 8,
      firstname: "Mocniejszy",
      surname: "Bramkarz",
      preferredposition1: 0,
      ...attributes(70),
    });
    const db = parseEaDb(
      buildScoutDb([
        table("players", [weaker, stronger]),
        table("teamplayerlinks", [
          {
            teamid: SCOUT_USER_TEAM_ID,
            playerid: 7,
            jerseynumber: 1,
            yearcontractvalidtil: 2012,
            position: 0,
          },
          {
            teamid: SCOUT_USER_TEAM_ID,
            playerid: 8,
            jerseynumber: 12,
            yearcontractvalidtil: 2012,
            position: 33,
          },
        ]),
      ]),
    );
    const players = buildPlayers(db, parseCareerSave(db, buildPlainSave().dataBin));
    const byId = (id: number) => players.find((player) => player.id === id);
    expect(byId(7)?.roleName).toBe("1. GK");
    expect(byId(8)?.roleName).toBe("2. GK");
    expect(byId(7)?.overall ?? 0).toBeLessThan(byId(8)?.overall ?? 0);
  });

  it("gives the user's club roles and states and the others targets, nothing without a career", () => {
    const db = parseEaDb(buildScoutDb());
    const career = buildPlayers(db, parseCareerSave(db, buildPlainSave().dataBin));
    const squad = career.filter((player) => player.clubId === SCOUT_USER_TEAM_ID);
    expect(squad.length).toBeGreaterThan(0);
    expect(squad.every((player) => player.role !== null && player.squadState !== null)).toBe(true);
    expect(career.some((player) => player.target !== null)).toBe(true);
    expect(buildPlayers(db).every((player) => player.role === null && player.target === null)).toBe(
      true,
    );
  });
});

describe("playerRoles: edges of the queues", () => {
  it("counts a player outside the club in no queue", () => {
    const backup = member(4, [40, 70, 50]);
    const outsider = member(20, [99, 99, 99], { clubId: 241 });
    expect(rolesOf([backup, outsider], [4])(backup).roleName).toBe("2. CB");
  });

  it("benches the first position of the team sheet that is no slot", () => {
    const backup = member(4, [40, 70, 50]);
    const sheet = new Map([...PLACED_SHEET, [4, BENCH_POSITION_FROM]]);
    expect(playerRoles([KEEPER, STOPPER, STRIKER, backup], sheet, FORMATION)(backup).roleName).toBe(
      "2. CB",
    );
  });

  it("ranks a benched player by the better OVR ahead of him at a code, whatever the ids", () => {
    const [low, high] = [member(4, [40, 50, 20]), member(5, [40, 60, 30])];
    const roles = rolesOf([low, high], [4, 5]);
    expect(roles(high).roleName).toBe("2. CB");
    expect(roles(low).roleName).toBe("3. CB");
  });

  it("takes the slot with the lowest number even where his OVR is higher", () => {
    // At ST one benched player is ahead of him (number 3, OVR 90); at CB none (number 2, OVR 60).
    const [player, ahead] = [member(4, [40, 60, 90]), member(5, [40, 30, 95])];
    expect(rolesOf([player, ahead], [4, 5])(player).roleName).toBe("2. CB");
  });

  it("puts a player placed outside the formation's slots after its slots", () => {
    const roles = playerRoles([KEEPER, STOPPER, STRIKER], new Map(PLACED_SHEET), [5, 30]);
    const roleOf = (player: Player) => roles(player).role ?? 0;
    expect(roles(KEEPER).roleName).toBe("1. GK");
    expect(roleOf(STOPPER)).toBeLessThan(roleOf(STRIKER));
    expect(roleOf(STRIKER)).toBeLessThan(roleOf(KEEPER));
  });

  it("leaves a goalkeeper a role in a formation without a goalkeeper slot", () => {
    const keeper = member(4, [70, 40, 50], { positionCode: 0 });
    const roles = playerRoles(
      [STOPPER, STRIKER, keeper],
      new Map([
        [2, 5],
        [3, 30],
        [4, BENCH],
      ]),
      [5, 30],
    );
    expect(roles(keeper).roleName).toBe("2. ST");
  });

  it("leaves a slot of the best eleven empty when the club has no player for it", () => {
    const roles = playerRoles(
      [KEEPER, STOPPER],
      new Map([
        [1, 0],
        [2, 5],
      ]),
      [0, 5, 30],
    );
    expect([roles(KEEPER), roles(STOPPER)].map((fields) => fields.bestElevenName)).toEqual([
      "GK",
      "CB",
    ]);
  });

  it("takes a target's higher OVR as the tie-break between slots of one number", () => {
    const roles = rolesOf([], []);
    expect(roles(member(20, [40, 80, 85], { clubId: 241 })).targetName).toBe("1. ST");
  });
});

describe("a club player's state: the limits", () => {
  it("develops nobody over 21 and calls a young player at his peak developed", () => {
    expect(squadStateOf({ age: 22, peakGain: 5, overallByAge: [60, 62] }, 1)).toBe("growing");
    expect(squadStateOf({ age: 20, peakGain: 0, overallByAge: [60, 62] }, 1)).toBe("developed");
  });

  it("calls a player with no lower season ahead of him not declining", () => {
    const veteran = { age: 31, peakGain: 0 };
    expect(squadStateOf({ ...veteran, overallByAge: [70] }, 3)).toBe("developed");
    expect(squadStateOf({ ...veteran, overallByAge: [70, 70] }, 3)).toBe("developed");
  });
});
