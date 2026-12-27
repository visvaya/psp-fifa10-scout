// Whether a club would lend a player to the user, and why not, decoded from the game's code: the same
// club refusals as a sale, a contract that has run out (the club is not asked), the loan list, and a
// score of the two clubs' prestige, the manager and the player against the user's squad.
import type { SaleRefusal, SaleVerdict } from "./sale-rule.ts";

/** The verdict on a loan: accepted, accepted only with a double offer, or why the club refuses. */
export type LoanVerdict = SaleRefusal | "not-listed" | "weak-team" | "lends" | "double-offer";

const LOAN_RULE = {
  /** The score's points for a single offer and for the double one. */
  singleOfferPoints: 2,
  doubleOfferPoints: 4,
  /** A score above this is accepted. */
  acceptedAbove: 0,
  /** The fit of a player no better than the squad's average: overall + this - average. */
  fitBonus: 15,
  /** The best squad rating counts this many times in the fit of a player better than it. */
  bestWeight: 2,
} as const;

/** What the loan verdict reads: the sale verdict, the loan list and the score's inputs. */
export interface LoanVerdictInput {
  readonly saleVerdict: SaleVerdict;
  readonly loanListed: boolean;
  /** The user's and the player's club international prestige (teams.internationalprestige). */
  readonly userPrestige: number;
  readonly clubPrestige: number;
  /** team_manager.prestige and upgrade_fin. */
  readonly managerPrestige: number;
  readonly negotiator: number;
  /** The integer mean and maximum OVR of the user's squad at its team-sheet positions. */
  readonly squadAverage: number;
  readonly squadBest: number;
  /** The player's OVR at his preferred position. */
  readonly overall: number;
}

/** The player's fit against the user's squad, one of the game's three branches. */
const fitOf = (overall: number, average: number, best: number): number => {
  if (best < overall) return LOAN_RULE.bestWeight * best - average - overall;
  return average < overall ? overall - average : overall + LOAN_RULE.fitBonus - average;
};

/**
 * The game's verdict on lending a player to the user, or null when there is no verdict (saleVerdict
 * null). A run-out contract lends without asking the club; the shared refusals and the loan list come
 * before the score.
 */
export const loanVerdictOf = ({
  saleVerdict,
  loanListed,
  userPrestige,
  clubPrestige,
  managerPrestige,
  negotiator,
  squadAverage,
  squadBest,
  overall,
}: LoanVerdictInput): LoanVerdict | null => {
  if (saleVerdict === null) return null;
  if (saleVerdict === "expired") return "lends";
  if (saleVerdict !== "sells") return saleVerdict;
  if (!loanListed) return "not-listed";
  const base =
    userPrestige -
    clubPrestige +
    Math.trunc((managerPrestige + negotiator) / 2) +
    fitOf(overall, squadAverage, squadBest);
  if (base + LOAN_RULE.singleOfferPoints > LOAN_RULE.acceptedAbove) return "lends";
  return base + LOAN_RULE.doubleOfferPoints > LOAN_RULE.acceptedAbove
    ? "double-offer"
    : "weak-team";
};

/** The loan fields from the game's verdict on lending the player to the user. */
export const loanFields = (verdict: LoanVerdict | null) => ({
  clubWillLoan: verdict === null ? null : verdict === "lends" || verdict === "double-offer",
  loanVerdict: verdict,
});
