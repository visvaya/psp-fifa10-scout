import { describe, expect, it } from "vitest";
import { parseCareerSave } from "../data/career-save.ts";
import { parseEaDb } from "../data/ea-db.ts";
import { loanFields, loanVerdictOf } from "./loan-rule.ts";
import type { LoanVerdictInput } from "./loan-rule.ts";
import { CURVE_COLUMNS } from "./overall-rating.ts";
import { buildPlayers } from "./players.ts";
import { daysSince1582, table } from "./test-support/player-fixtures.ts";
import { buildPlainSave, buildScoutDb, SCOUT_USER_TEAM_ID } from "./test-support/scout-db.ts";

/** A rising development curve for every age, so the at-peak profile changes the ratings. */
const risingCurve = (id: number): Record<string, number> => ({
  id,
  ...Object.fromEntries(
    CURVE_COLUMNS.map((column, index) => [column, Math.min(99, 40 + 2 * index)]),
  ),
});

/** A listed player who scores enough for a single offer (fit 15, score 17). */
const BASE: LoanVerdictInput = {
  saleVerdict: "sells",
  loanListed: true,
  userPrestige: 0,
  clubPrestige: 0,
  managerPrestige: 0,
  negotiator: 0,
  squadAverage: 60,
  squadBest: 70,
  overall: 60,
};

/** The verdict for a player whose fit against the squad is `overall`, `average`, `best`. */
const verdictForFit = (
  fit: Pick<LoanVerdictInput, "overall" | "squadAverage" | "squadBest">,
  clubPrestige: number,
): ReturnType<typeof loanVerdictOf> => loanVerdictOf({ ...BASE, ...fit, clubPrestige });

/** The fit inputs of a player: overall, squad average and squad best. */
const squadFit = (overall: number, squadAverage: number, squadBest: number) => ({
  overall,
  squadAverage,
  squadBest,
});

/** The verdicts around an exact fit: single 1, single 0 (double 2), single -2 (double 0). */
const fitVerdicts = (
  fit: Pick<LoanVerdictInput, "overall" | "squadAverage" | "squadBest">,
  value: number,
): readonly (string | null)[] => [
  verdictForFit(fit, value + 1),
  verdictForFit(fit, value + 2),
  verdictForFit(fit, value + 4),
];
const FIT_WORDS = ["lends", "double-offer", "weak-team"] as const;

describe("loanVerdictOf", () => {
  it("gives every verdict and none without a sale verdict", () => {
    expect(loanVerdictOf({ ...BASE, saleVerdict: null })).toBeNull();
    expect(loanVerdictOf({ ...BASE, saleVerdict: "expired", loanListed: false })).toBe("lends");
    expect(loanVerdictOf(BASE)).toBe("lends");
    expect(loanVerdictOf({ ...BASE, clubPrestige: 17 })).toBe("double-offer");
    expect(loanVerdictOf({ ...BASE, clubPrestige: 19 })).toBe("weak-team");
    expect(loanVerdictOf({ ...BASE, loanListed: false, clubPrestige: 99 })).toBe("not-listed");
  });

  it("returns the shared refusals before the loan list and the score", () => {
    for (const refusal of ["position", "squad", "rivals"] as const) {
      expect(
        loanVerdictOf({
          ...BASE,
          saleVerdict: refusal,
          loanListed: false,
          clubPrestige: 99,
        }),
      ).toBe(refusal);
    }
  });

  it("accepts a single score of 1, not 0, and a double offer turns 0 and -1 into accepted, -2 not", () => {
    // Fit 15: the single score is 17 - clubPrestige.
    const fit = squadFit(60, 60, 70);
    expect([16, 17, 18, 19].map((club) => verdictForFit(fit, club))).toEqual([
      "lends",
      "double-offer",
      "double-offer",
      "weak-team",
    ]);
  });

  it("truncates half the manager's prestige and the negotiator's level", () => {
    expect(
      loanVerdictOf({
        ...BASE,
        managerPrestige: 1,
        negotiator: 4,
        clubPrestige: 19,
      }),
    ).toBe("double-offer");
  });

  it("fits a player above the best, between the best and average, or no better than the average", () => {
    const cases = [
      [squadFit(80, 60, 70), 0],
      [squadFit(70, 60, 85), 10],
      [squadFit(70, 80, 90), 5],
    ] as const;
    for (const [fit, value] of cases) expect(fitVerdicts(fit, value)).toEqual(FIT_WORDS);
  });

  it("treats an overall equal to the best as not above it, and one equal to the average as no better", () => {
    const cases = [
      [squadFit(70, 60, 70), 10],
      [squadFit(70, 70, 80), 15],
    ] as const;
    for (const [fit, value] of cases) expect(fitVerdicts(fit, value)).toEqual(FIT_WORDS);
  });

  it("makes the club willing only for the accepted verdicts, and null for none", () => {
    expect(loanFields(null)).toEqual({ clubWillLoan: null, loanVerdict: null });
    expect(loanFields("lends")).toEqual({ clubWillLoan: true, loanVerdict: "lends" });
    expect(loanFields("double-offer")).toEqual({
      clubWillLoan: true,
      loanVerdict: "double-offer",
    });
    for (const verdict of ["position", "squad", "rivals", "not-listed", "weak-team"] as const) {
      expect(loanFields(verdict)).toEqual({ clubWillLoan: false, loanVerdict: verdict });
    }
  });
});

/** Messi on the loan list, rated 90 today, with the prestige of the user's club and its manager. */
const messiVerdict = (
  prestige: { readonly club: number; readonly manager?: number; readonly negotiator?: number },
  profile = { afterSigning: false, atPeak: false },
) => {
  const base = parseEaDb(
    buildScoutDb([
      table("teams", [
        { teamid: 241, teamname: "Lender", overallrating: 84, internationalprestige: 19 },
        {
          teamid: SCOUT_USER_TEAM_ID,
          teamname: "User",
          overallrating: 66,
          internationalprestige: prestige.club,
        },
        { teamid: 10, teamname: "Third", overallrating: 58, internationalprestige: 4 },
      ]),
      table("team_manager", [
        {
          team_id: SCOUT_USER_TEAM_ID,
          firstname: "Anna",
          surname: "Kariera",
          last_game_number: daysSince1582(2009, 8, 8) * 1024,
          currency: 0,
          prestige: prestige.manager ?? 0,
          upgrade_fin: prestige.negotiator ?? 0,
        },
      ]),
      table("curves", [risingCurve(1), risingCurve(3), risingCurve(15)]),
      table("career_transfer_list", [{ playerid: 158_023, is_loan: 1, sold: 0 }]),
    ]),
  );
  const career = parseCareerSave(base, buildPlainSave().dataBin);
  return buildPlayers(base, career, undefined, profile).find((player) => player.id === 158_023)
    ?.loanVerdict;
};

describe("loanVerdictOf through buildPlayers", () => {
  const db = parseEaDb(buildScoutDb());
  const save = parseCareerSave(db, buildPlainSave().dataBin);
  const playerIn = (career: typeof save, id: number, base = db) =>
    buildPlayers(base, career).find((player) => player.id === id);
  const verdictOf = (career: typeof save, id: number, base = db) =>
    playerIn(career, id, base)?.loanVerdict;
  const loanOf = (career: typeof save, id: number, base = db) =>
    playerIn(career, id, base)?.clubWillLoan;

  it("gives a loan-listed player the club's verdict, and an unlisted player not-listed", () => {
    const listed = playerIn(save, 1017);
    expect(listed?.loanListed).toBe(true);
    expect(listed?.loanVerdict).toBe("position");
    expect(listed?.clubWillLoan).toBe(false);
    const unlisted = playerIn(save, 158_023);
    expect(unlisted?.loanListed).toBe(false);
    expect(unlisted?.loanVerdict).toBe("not-listed");
    expect(unlisted?.clubWillLoan).toBe(false);
  });

  it("scores a loan-listed player whose club does not refuse", () => {
    const listMessi = parseEaDb(
      buildScoutDb([table("career_transfer_list", [{ playerid: 158_023, is_loan: 1, sold: 0 }])]),
    );
    const messiSave = parseCareerSave(listMessi, buildPlainSave().dataBin);
    expect(playerIn(messiSave, 158_023, listMessi)?.loanVerdict).toBe("weak-team");
    expect(playerIn(messiSave, 158_023, listMessi)?.clubWillLoan).toBe(false);
  });

  it("lends a run-out contract without asking the club or the loan list", () => {
    expect(playerIn(save, 1000)?.loanListed).toBe(false);
    expect(verdictOf(save, 1000)).toBe("lends");
    expect(loanOf(save, 1000)).toBe(true);
  });

  it("has no verdict for the user's own player, no save, or a loan by the user's club", () => {
    expect(verdictOf(save, 7)).toBeNull();
    expect(loanOf(save, 7)).toBeNull();
    expect(buildPlayers(db).every((player) => player.clubWillLoan === null)).toBe(true);
    expect(buildPlayers(db).every((player) => player.loanVerdict === null)).toBe(true);
    const lentOut = new Map([
      ...save,
      ["career_loaned_list", [{ playerid: 1017, oldteamid: SCOUT_USER_TEAM_ID }]],
    ]);
    expect(verdictOf(lentOut, 1017)).toBeNull();
  });

  // His fit is -33 (best 54, average 51), so 32 points of prestige over his club give a score of 1.
  it("scores with the prestige of both clubs, the manager and the negotiator", () => {
    expect(messiVerdict({ club: 51 })).toBe("lends");
    expect(messiVerdict({ club: 50 })).toBe("double-offer");
    expect(messiVerdict({ club: 48 })).toBe("weak-team");
    expect(messiVerdict({ club: 50, manager: 2 })).toBe("lends");
    expect(messiVerdict({ club: 50, negotiator: 2 })).toBe("lends");
  });

  it("judges today's player and squad under the after-signing and at-peak profiles", () => {
    // The ratings after signing would score 2 points less, those at the peak 56 more.
    expect(messiVerdict({ club: 51 }, { afterSigning: true, atPeak: false })).toBe("lends");
    expect(messiVerdict({ club: 45 }, { afterSigning: false, atPeak: true })).toBe("weak-team");
  });

  it("has no verdict for a player already on loan between two other clubs", () => {
    const lent = new Map([...save, ["career_loaned_list", [{ playerid: 1000, oldteamid: 10 }]]]);
    expect(verdictOf(save, 1000)).toBe("lends");
    expect(verdictOf(lent, 1000)).toBeNull();
    expect(loanOf(lent, 1000)).toBeNull();
  });

  it("puts the shared refusals before the loan list", () => {
    const wide = buildPlayers(db, save)
      .filter((player) => player.clubId === 241 && player.positionCode === 15)
      .map((player) => ({ playerid: player.id, oldteamid: 10 }));
    const lent = new Map([...save, ["career_loaned_list", wide]]);
    expect(verdictOf(lent, 158_023)).toBe("position");
    const rivals = parseEaDb(
      buildScoutDb([table("historicrivalries", [{ clubid1: SCOUT_USER_TEAM_ID, clubid2: 241 }])]),
    );
    const rivalSave = parseCareerSave(rivals, buildPlainSave().dataBin);
    expect(verdictOf(rivalSave, 158_023, rivals)).toBe("rivals");
  });
});
