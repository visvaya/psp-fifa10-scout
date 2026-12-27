// One immutable summary per player: fifa.db's players joined with their club, league, national team
// and nationality, and with a career save also the save's links, date and season stats.
import {
  careerList,
  careerManager,
  effectiveRows,
  seasonStartDate,
  userFormationCodes,
} from "../data/career-save.ts";
import type { CareerSave } from "../data/career-save.ts";
import { ageOn, birthdateToDate, num, readTable } from "../data/ea-db.ts";
import type { EaDb, EaDbRow } from "../data/ea-db.ts";
import { TRAIT_NAMES } from "./attributes.ts";
import type { Attributes, TraitName } from "./attributes.ts";
import { bestPeakFields } from "./best-peak.ts";
import type { BestPeakKey } from "./best-peak.ts";
import { SCOUT_CONFIG } from "./config.ts";
import { rater, TODAY } from "./player-rating.ts";
import type { ProfileMode, Rating } from "./player-rating.ts";
import { dueLevelUp, NO_LEVEL_UP, squadLevelUp } from "./level-up.ts";
import type { LevelUpFields } from "./level-up.ts";
import { initialNameOf, nameCollator, searchKey } from "./player-names.ts";
import { composedPortraitOf } from "./portraits.ts";
import { byPositionCode } from "./overall-rating.ts";
import type { Curves } from "./overall-rating.ts";
import { careerLinks, placementsOf, teamFields, teamsById } from "./placements.ts";
import type { Placement, TeamFields } from "./placements.ts";
import { financeOf, NO_FINANCE } from "./player-finance.ts";
import { loanFields, loanVerdictOf } from "./loan-rule.ts";
import type { LoanVerdict } from "./loan-rule.ts";
import { squadStrengthOf } from "./offer.ts";
import { saleFields, saleVerdictOf } from "./sale-rule.ts";
import type { SaleRefusal, SaleVerdict } from "./sale-rule.ts";
import type { Finance, FinanceInput } from "./player-finance.ts";
import { positionOf } from "./positions.ts";
import type { PositionGroup } from "./positions.ts";
import { lastSeasonAge, retiresAfterSeason } from "./retirement.ts";
import { NO_ROLES, playerRoles } from "./roles.ts";
import type { RoleFields, RoleInput, RoleKey } from "./roles.ts";
import { seasonStats, statOf } from "./season-stats.ts";
import type { SeasonStats } from "./season-stats.ts";
import { clubStarsOf } from "./team-stars.ts";
import { marketFields, transferMarketOf } from "./transfer-market.ts";
import type { TransferMarket } from "./transfer-market.ts";

export interface Player extends Finance, SeasonStats, TeamFields, RoleFields, LevelUpFields {
  readonly id: number;
  readonly name: string;
  /** The first name as an initial ("L. Messi"), for narrow places; null for a player with one name. */
  readonly initialName: string | null;
  /** The name folded by searchKey, for text search. */
  readonly searchName: string;
  /** Position in alphabetical order of names (ties by id): Polish, or the chosen game language's. */
  readonly nameOrder: number;
  /**
   * From the generated youth pool, shown only when the save places him: in a team, the user's academy,
   * the transfer list or the game's shortlist (a scouted junior not signed yet).
   */
  readonly youth: boolean;
  /** In the user's youth academy (careers only): a junior of the user's club without a team link. */
  readonly academy: boolean;
  /** Linked to the game's free-agent team, so any club can sign him (careers only). */
  readonly freeAgent: boolean;
  /**
   * Years to the end of the contract as the game counts them: its end year minus the year the season
   * started; 1 runs out at the end of this season, 0 or less has already run out (a free
   * transfer). Null without a contract.
   */
  readonly contractYearsLeft: number | null;
  readonly age: number;
  /** His age on the season's first match day, his place on his curves all season; else `age`. */
  readonly seasonAge: number;
  /** His season age in the season after which he retires (retirement.ts), on the charts' ages. */
  readonly lastSeasonAge: number;
  /** The calendar year of birth; contract ages count from it to the season's end. */
  readonly birthYear: number;
  readonly positionCode: number;
  readonly positionName: string;
  readonly positionGroup: PositionGroup;
  readonly preferredFoot: "left" | "right";
  /** Centimetres. */
  readonly height: number;
  /** Kilograms. */
  readonly weight: number;
  /** With a save, the career potential: the database's plus the save's potential delta. */
  readonly potential: number;
  /** The highest OVR the development curves project at the preferred position; career only. */
  readonly peak: number | null;
  /** Peak minus OVR: how much he still grows along the curves; career only. */
  readonly peakGain: number | null;
  /** The highest peak over all position codes, at bestPeakCode (best-peak.ts); career only. */
  readonly bestPeak: number | null;
  readonly bestPeakCode: number | null;
  /** The short name of bestPeakCode, in the game language once localized. */
  readonly bestPeakName: string | null;
  /** The best peak minus the OVR at the same position; career only. */
  readonly bestPeakGain: number | null;
  /** OVR at the preferred position: aged to the season's first match day with a save, from fifa.db without. */
  readonly overall: number;
  /** Potential minus OVR. */
  readonly growth: number;
  /** bodysizecode, 1..3; the game does not name the codes. */
  readonly bodyType: number;
  /** 1..5 stars (weakfootability 0..4). */
  readonly weakFoot: number;
  /** 1..5 stars. */
  readonly internationalReputation: number;
  /** 1..5. */
  readonly learningSpeed: number;
  readonly retirementAge: number;
  /** He retires when this season ends (retirement.ts). */
  readonly retiring: boolean;
  /** developmenttypecode and developmentstylecode, the codes of the growth curves. */
  readonly developmentType: number;
  readonly developmentStyle: number;
  /** The yes/no columns set for him, in TRAIT_NAMES order. */
  readonly traits: readonly TraitName[];
  /** OVR at each position code 0..31, rated the same way. */
  readonly overallByCode: readonly number[];
  /** The peak OVR at each position code 0..31; empty without a career. */
  readonly peakByCode: readonly number[];
  /**
   * OVR at the preferred position at each age from seasonAge to 45, the curves' last: index 0 is this
   * season. Empty without a career.
   */
  readonly overallByAge: readonly number[];
  readonly attributes: Attributes;
  /** The club's stars 0.5..5 by the game's rule, from its current squad (team-stars.ts). */
  readonly clubStars: number | null;
  readonly nationalityId: number;
  readonly nationalityName: string | null;
  /** The game's composed portrait of his face (portraits.ts); his real one, if any, follows from id. */
  readonly composedPortrait: string;
  /**
   * The rolling match rating (KR, from all matches, not a season average) with one decimal, as the
   * game's stats screen shows it: the save keeps it times ten (playerstats.form; 5 of 5 league ratings
   * on that screen agree).
   */
  readonly form: number | null;
  readonly morale: number | null;
  /** Days out injured, from the save. */
  readonly injuryDays: number | null;
  /** Listed for a transfer in the save's window and not sold yet. */
  readonly transferListed: boolean;
  /** Listed for a loan and not loaned yet. */
  readonly loanListed: boolean;
  /** The club he is on loan from (career only); null when he plays for his own club. */
  readonly loanedFromId: number | null;
  readonly loanedFromName: string | null;
  /** The parent club's teams.overallrating; null when he is not on loan or the club has no team row. */
  readonly loanedFromRating: number | null;
  /**
   * In a career, whether his club may sell him to the user at all (sale-rule.ts); null without a club or
   * career, or in the user's club.
   */
  readonly clubWillSell: boolean | null;
  /** Why the game refuses any offer for him; null when it does not, or when clubWillSell is null. */
  readonly saleRefusal: SaleRefusal | null;
  /**
   * In a career, whether his club may lend him to the user at all (loan-rule.ts); null without a club or
   * career, in the user's club, or for the user's own player on loan elsewhere.
   */
  readonly clubWillLoan: boolean | null;
  /** The loan verdict (loan-rule.ts); null when clubWillLoan is null. */
  readonly loanVerdict: LoanVerdict | null;
  /** On the user's shortlist in the game (the save's career_shortlist). */
  readonly shortlisted: boolean;
}

interface Context {
  readonly referenceDate: Date;
  /** The year the season started, from which the game counts contract years. */
  readonly seasonYear: number;
  readonly placements: ReadonlyMap<number, Placement>;
  readonly countries: ReadonlyMap<number, string>;
  readonly stats: ReadonlyMap<number, EaDbRow>;
  readonly market: TransferMarket;
  readonly teams: ReturnType<typeof teamsById>;
  readonly shortlist: ReadonlySet<number>;
  readonly academy: ReadonlySet<number>;
  /** Career only. */
  readonly saleVerdict: ((playerId: number) => SaleVerdict) | null;
  /** The experience bar of the user's squad (level-up.ts); none without a save or outside the squad. */
  readonly levelUp: (playerId: number) => LevelUpFields;
  readonly freeAgents: ReadonlySet<number>;
  readonly rate: (row: EaDbRow) => Rating;
  /** The user's starting eleven, which a tie for the best peak goes by; empty without a save. */
  readonly formationCodes: readonly number[];
  /** Career only. */
  readonly finance: ((input: FinanceInput) => Finance) | null;
}

/** The years from `start` to `end`, as the game counts contract years; null without an end. */
const yearsAfter = (end: number | null, start: number): number | null =>
  end === null ? null : end - start;

/** The rolling match rating, stored times ten. */
const ratingOf = (stats: EaDbRow | undefined): number | null => {
  const tenths = statOf(stats, "form");
  return tenths === null ? null : tenths / 10;
};

const profileFields = (row: EaDbRow, seasonYear: number, seasonAge: number) => ({
  bodyType: num(row, "bodysizecode"),
  weakFoot: num(row, "weakfootability") + 1,
  internationalReputation: num(row, "internationalreputation"),
  learningSpeed: num(row, "learningspeed"),
  retirementAge: num(row, "retirementage"),
  retiring: retiresAfterSeason(
    birthdateToDate(num(row, "birthdate")),
    num(row, "retirementage"),
    seasonYear,
  ),
  seasonAge,
  lastSeasonAge: lastSeasonAge(
    birthdateToDate(num(row, "birthdate")),
    num(row, "retirementage"),
    seasonYear,
    seasonAge,
  ),
  developmentType: num(row, "developmenttypecode"),
  developmentStyle: num(row, "developmentstylecode"),
  traits: TRAIT_NAMES.filter((trait) => num(row, trait) === 1),
});

type Summary = Omit<Player, "nameOrder" | "clubStars" | RoleKey | "clubWillLoan" | "loanVerdict">;

const summary = (row: EaDbRow, context: Context): Summary => {
  const id = num(row, "playerid");
  const position = positionOf(num(row, "preferredposition1"));
  const stats = context.stats.get(id);
  const nationalityId = num(row, "nationality");
  const [firstName, surname] = [String(row["firstname"]).trim(), String(row["surname"]).trim()];
  const name = `${firstName} ${surname}`.trim();
  const { attributes, potential, overallAt, peakByCode, overallByAge, seasonAge, yearsAhead } =
    context.rate(row);
  const age = ageOn(birthdateToDate(num(row, "birthdate")), context.referenceDate) + yearsAhead;
  const { club } = context.placements.get(id) ?? {};
  const money = club && { link: club.link, prestige: club.team.prestige };
  const overallByCode = byPositionCode(overallAt);
  const rate = (code: number): number => overallByCode[code] ?? 0;
  const overall = rate(num(row, "preferredposition1"));
  const peak = peakByCode[num(row, "preferredposition1")] ?? null;
  const team = teamFields(context.placements.get(id) ?? {}, context.market.loanedFrom.has(id));
  const player: Omit<Summary, BestPeakKey> = {
    id,
    name,
    initialName: initialNameOf(firstName, surname),
    searchName: searchKey(name),
    youth: id >= SCOUT_CONFIG.youthPlayerIdStart,
    academy: context.academy.has(id),
    freeAgent: context.freeAgents.has(id),
    age,
    birthYear: birthdateToDate(num(row, "birthdate")).getUTCFullYear(),
    positionCode: num(row, "preferredposition1"),
    positionName: position.name,
    positionGroup: position.group,
    preferredFoot: num(row, "preferredfoot") === 1 ? "left" : "right",
    height: num(row, "height"),
    weight: num(row, "weight"),
    potential,
    peak,
    overall,
    growth: potential - overall,
    peakGain: peak === null ? null : peak - overall,
    ...profileFields(row, context.seasonYear + yearsAhead, seasonAge ?? age),
    overallByCode,
    peakByCode,
    overallByAge,
    attributes,
    ...team,
    contractYearsLeft: yearsAfter(team.contractEndYear, context.seasonYear),
    nationalityId,
    nationalityName: context.countries.get(nationalityId) ?? null,
    composedPortrait: composedPortraitOf(row),
    form: ratingOf(stats),
    morale: statOf(stats, "morale"),
    ...seasonStats(stats),
    injuryDays: statOf(stats, "injurydaysout"),
    ...dueLevelUp(context.levelUp(id), overall, potential),
    ...marketFields(context.market, context.teams, id),
    ...saleFields(context.saleVerdict?.(id) ?? null),
    shortlisted: context.shortlist.has(id),
    ...(context.finance?.({ row, age, club: money, overallAt, yearsAhead }) ?? NO_FINANCE),
  };
  return { ...player, ...bestPeakFields(player, context.formationCodes) };
};

/** Each summary frozen with its nameOrder; the order is computed once so sorts stay numeric. */
export const withNameOrder = (
  players: readonly Omit<Player, "nameOrder">[],
  collator: Intl.Collator = nameCollator(),
): readonly Player[] => {
  const order = new Map(
    [...players]
      .sort((a, b) => collator.compare(a.name, b.name) || a.id - b.id)
      .map((player, index) => [player, index]),
  );
  return Object.freeze(
    players.map((player) => Object.freeze({ ...player, nameOrder: order.get(player) ?? 0 })),
  );
};
/**
 * The date ages are taken on (the last game, else the season's start) and the year the season started;
 * without a save, the database's own start.
 */
const datesOf = (db: EaDb, save: CareerSave | undefined) => {
  if (save === undefined) {
    const start = new Date(SCOUT_CONFIG.referenceDateIso);
    return { referenceDate: start, seasonYear: start.getUTCFullYear() };
  }
  const seasonStart = seasonStartDate(db, save);
  return {
    referenceDate: careerManager(db, save).lastGameDate ?? seasonStart,
    seasonYear: seasonStart.getUTCFullYear(),
  };
};

/**
 * Each player's role, state and targets (roles.ts) from the user club's team sheet; none without a career
 * or a formation, so the links need no positions then.
 */
const rolesIn = (
  db: EaDb,
  save: CareerSave | undefined,
  links: readonly EaDbRow[],
  players: readonly RoleInput[],
): ((player: RoleInput) => RoleFields) => {
  const formationCodes = save === undefined ? [] : userFormationCodes(db, save);
  if (save === undefined || formationCodes.length === 0) return () => NO_ROLES;
  const { teamId } = careerManager(db, save);
  const sheet = new Map(
    links
      .filter((link) => num(link, "teamid") === teamId)
      .map((link) => [num(link, "playerid"), num(link, "position")]),
  );
  return playerRoles(players, sheet, formationCodes);
};

/** The parts of the context only a career save has: none without one. */
const careerParts = (
  db: EaDb,
  save: CareerSave | undefined,
  placements: ReadonlyMap<number, Placement>,
): Pick<Context, "saleVerdict" | "levelUp"> =>
  save === undefined
    ? { saleVerdict: null, levelUp: () => NO_LEVEL_UP }
    : { saleVerdict: saleVerdictOf(db, save, placements), levelUp: squadLevelUp(db, save) };

interface LoanBuild {
  readonly db: EaDb;
  readonly save: CareerSave | undefined;
  readonly links: readonly EaDbRow[];
  readonly curves: Curves | undefined;
  readonly profile: ProfileMode;
  readonly rows: readonly EaDbRow[];
  readonly summaries: readonly Summary[];
  readonly context: Context;
}

/**
 * The loan verdicts of this build. The game judges today's player and squad in a profile too, so with
 * one the players the score reads, the user's squad and the loan list, are rated again as of today.
 */
const loanVerdictsIn = (build: LoanBuild): ((player: Summary) => LoanVerdict | null) => {
  const { db, save, links, curves, profile, rows, summaries, context } = build;
  if (save === undefined) return () => null;
  const { market, teams } = context;
  const manager = careerManager(db, save);
  const squad = new Set(
    links
      .filter((link) => num(link, "teamid") === manager.teamId)
      .map((link) => num(link, "playerid")),
  );
  const isScored = (id: number) => squad.has(id) || market.loanListed.has(id);
  const todayRate =
    profile.afterSigning || profile.atPeak
      ? rater(db, save, curves, { ...TODAY, loanedFrom: market.loanedFrom })
      : null;
  const todayPlayers =
    todayRate === null
      ? summaries
      : rows
          .filter((row) => isScored(num(row, "playerid")))
          .map((row) => {
            const id = num(row, "playerid");
            const positionCode = num(row, "preferredposition1");
            const overallByCode = byPositionCode(todayRate(row).overallAt);
            return { id, positionCode, overall: overallByCode[positionCode] ?? 0, overallByCode };
          });
  const todayById = new Map(todayPlayers.map((player) => [player.id, player]));
  const strength = squadStrengthOf(db, save, manager.teamId, todayPlayers);
  const userPrestige = teams.get(manager.teamId)?.clubPrestige ?? 0;
  return (player) =>
    loanVerdictOf({
      saleVerdict: context.saleVerdict?.(player.id) ?? null,
      loanListed: market.loanListed.has(player.id),
      userPrestige,
      clubPrestige: player.clubPrestige ?? 0,
      managerPrestige: manager.prestige,
      negotiator: manager.negotiator,
      squadAverage: strength.average,
      squadBest: strength.best,
      overall: todayById.get(player.id)?.overall ?? player.overall,
    });
};

/** The player rows the list shows: the fixed players and the youth the game places. */
const placedPlayerRows = (
  db: EaDb,
  placed: readonly (readonly EaDbRow[])[],
): readonly EaDbRow[] => {
  const ids = new Set(placed.flat().map((row) => num(row, "playerid")));
  return readTable(db, "players").filter(
    (row) =>
      num(row, "playerid") < SCOUT_CONFIG.youthPlayerIdStart || ids.has(num(row, "playerid")),
  );
};

/**
 * Every player with his club and nationality; youth-pool players only when a team link, or the
 * save's youth academy, transfer list or shortlist, places them. With a save, links and stats come from it and ages are taken on its last game date.
 * `curves`: the database's curves when the caller has read them already. `profile`: with afterSigning,
 * players outside the user's squad, but loaned ones, as the game rates them once signed, their potential
 * up by signingDelta; with atPeak, every player in the season of his peak OVR at his preferred position.
 */
export const buildPlayers = (
  db: EaDb,
  save?: CareerSave,
  curves?: Curves,
  profile: ProfileMode = TODAY,
): readonly Player[] => {
  const { afterSigning, atPeak } = profile;
  const links =
    save === undefined
      ? readTable(db, "teamplayerlinks")
      : effectiveRows(db, save, "teamplayerlinks");
  const stats = save === undefined ? [] : effectiveRows(db, save, "playerstats");
  const transferList = save === undefined ? [] : effectiveRows(db, save, "career_transfer_list");
  const teams = teamsById(db, save);
  const placements = placementsOf(save === undefined ? links : careerLinks(db, save), teams);
  const academy = save === undefined ? [] : effectiveRows(db, save, "career_youth_accademy");
  const shortlist = careerList(db, save, "career_shortlist");
  const market = transferMarketOf(transferList, careerList(db, save, "career_loaned_list"));
  const prestigeOf = (teamId: number) => teams.get(teamId)?.prestige ?? null;
  const context: Context = {
    ...datesOf(db, save),
    placements,
    countries: new Map(
      readTable(db, "country").map((row) => [num(row, "countryid"), String(row["countryname"])]),
    ),
    stats: new Map(stats.map((row) => [num(row, "playerid"), row])),
    market,
    teams,
    shortlist: new Set(shortlist.map((row) => num(row, "playerid"))),
    academy: new Set(academy.map((row) => num(row, "playerid"))),
    freeAgents: new Set(
      links
        .filter((row) => num(row, "teamid") === SCOUT_CONFIG.freeAgentTeamId)
        .map((row) => num(row, "playerid")),
    ),
    rate: rater(db, save, curves, { ...profile, loanedFrom: market.loanedFrom }),
    formationCodes: save === undefined ? [] : userFormationCodes(db, save),
    finance:
      save === undefined
        ? null
        : financeOf(db, save, { loanedFrom: market.loanedFrom, prestigeOf, afterSigning, atPeak }),
    ...careerParts(db, save, placements),
  };
  // The game keeps generated players out of the leagues until it places them (overall-rating.md, F2).
  const rows = placedPlayerRows(db, [links, academy, transferList, shortlist]);
  const summaries = rows.map((row) => summary(row, context));
  // A club's stars need its whole squad's OVRs; the summaries are this build's own, so they take the
  // stars and roles in place before withNameOrder freezes its copies.
  const [starsOf, rolesOf] = [clubStarsOf(summaries, links), rolesIn(db, save, links, summaries)];
  const loanOf = loanVerdictsIn({ db, save, links, curves, profile, rows, summaries, context });
  return withNameOrder(
    summaries.map((player) =>
      Object.assign(player, {
        clubStars: starsOf(player.clubId),
        ...rolesOf(player),
        ...loanFields(loanOf(player)),
      }),
    ),
  );
};
