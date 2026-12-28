// The card's folded sections and the fact rows they show: contract and price, profile with traits,
// the best peak, and every attribute in the game's groups.
import type { JSX, ReactNode } from "react";
import type { CurrencyCode } from "../data/career-save.ts";
import { otherPeakChoices } from "../logic/best-peak.ts";
import type { AttributeName } from "../logic/attributes.ts";
import type { Player } from "../logic/players.ts";
import { AttributeValue } from "./attribute-value.tsx";
import { contractFacts, money } from "./card-contract.tsx";
import { type Fact, Facts, yesNo } from "./facts.tsx";
import { FieldHelp, WarnedValue } from "./field-help.tsx";
import { type ImageName, GameImage, leagueLogoOf } from "./game-image.tsx";
import { Icon } from "./icon.tsx";
import { MissingValue } from "./player-list.tsx";
import { type PositionNames, PositionName, ratingChoiceName } from "./position-name.tsx";
import { codeName } from "./text-code-names.ts";
import { Stars } from "./stars.tsx";
import {
  FILTER_SECTION_LABELS,
  FLAG_LABELS,
  formatNumber,
  LIST_LABELS,
  RANGE_LABELS,
  TEXT,
} from "./text.ts";
import { ATTRIBUTE_GROUP_LABELS, ATTRIBUTE_LABELS } from "./text-attributes.ts";
import { FIELD_HELP, HELP_TEXT, WARNING_TEXT } from "./text-help.ts";

export type CardSectionId =
  | "contract"
  | "offer"
  | "attributes"
  | "season"
  | "profile"
  | "positions";

const ATTRIBUTE_GROUPS: readonly (readonly [
  keyof typeof ATTRIBUTE_GROUP_LABELS,
  readonly AttributeName[],
])[] = [
  ["physical", ["acceleration", "sprintspeed", "stamina", "strength", "aggression"]],
  [
    "technique",
    ["ballcontrol", "dribbling", "crossing", "shortpassing", "longpassing", "freekicks"],
  ],
  ["shooting", ["finishing", "shotpower", "longshotaccuracy", "heading"]],
  ["mental", ["reactions", "positioning", "tacticalawareness", "playercomposure"]],
  ["defending", ["marking", "tackling"]],
  ["goalkeeping", ["gkdiving", "gkpositioning", "handling", "reflexes"]],
];

const optional = (value: number | string | null): ReactNode =>
  value === null ? TEXT.card.none : typeof value === "number" ? formatNumber(value) : value;

/** A name with the game's image before it, or "brak" without a name. */
const imaged = (image: ImageName | null, name: string | null): ReactNode =>
  name === null ? (
    TEXT.card.none
  ) : (
    <>
      <GameImage image={image} />
      {name}
    </>
  );

/**
 * A folded section of the card: its summary names it, its explanation sits after the name on the
 * summary's line, and a closed section keeps its content out of sight (but still in the DOM).
 */
export const CardSection = (props: {
  readonly id: string;
  readonly title: string;
  readonly help?: string;
  readonly open: boolean;
  readonly onToggle: (open: boolean) => void;
  readonly children: ReactNode;
}): JSX.Element => (
  <div className="card-section">
    <details
      id={props.id}
      open={props.open}
      onToggle={(event) => {
        props.onToggle(event.currentTarget.open);
      }}
    >
      <summary>
        <span>{props.title}</span>
        <Icon name="open" size={16} className="card-section-arrow" />
      </summary>
      <div className="card-section-body">{props.children}</div>
    </details>
    {props.help === undefined ? null : (
      <span className="card-section-help">
        <span className="card-section-spacer" data-title={props.title} />
        <FieldHelp label={props.title} text={props.help} />
      </span>
    )}
  </div>
);

/** The contract, money, league and feet of the card's "Kontrakt i cena" section. */
export const ContractFacts = (props: {
  readonly player: Player;
  readonly currency: CurrencyCode | null;
}): JSX.Element => (
  <Facts
    facts={[
      ...money(props.player, props.currency),
      ...contractFacts(props.player),
      [TEXT.card.league, imaged(leagueLogoOf(props.player.leagueId), props.player.leagueName)],
      [TEXT.card.foot, props.player.preferredFoot === "left" ? TEXT.card.left : TEXT.card.right],
      [
        TEXT.card.weakFoot,
        <Stars key="weak-foot" value={props.player.weakFoot} />,
        FIELD_HELP.weakFoot,
      ],
    ]}
  />
);

/** The club's stars and prestige under its rating; a dash without a club. */
const clubFields = ({ clubStars, leaguePrestige, clubPrestige }: Player): readonly Fact[] => [
  [
    RANGE_LABELS.clubStars,
    clubStars === null ? <MissingValue key="stars" /> : <Stars key="stars" value={clubStars} />,
    FIELD_HELP.clubStars,
  ],
  [
    RANGE_LABELS.leaguePrestige,
    leaguePrestige === null ? <MissingValue key="league" /> : formatNumber(leaguePrestige),
    FIELD_HELP.leaguePrestige,
  ],
  [
    RANGE_LABELS.clubPrestige,
    clubPrestige === null ? <MissingValue key="club" /> : formatNumber(clubPrestige),
    FIELD_HELP.clubPrestige,
  ],
];

/** The profile rows: growth, reputation, retirement, development, body, club and traits. */
const profileFacts = (player: Player, showPotential: boolean): readonly Fact[] => [
  ...(showPotential
    ? [[RANGE_LABELS.growth, formatNumber(player.growth), FIELD_HELP.growth] as const]
    : []),
  ...(showPotential && player.peakGain !== null
    ? [[RANGE_LABELS.peakGain, formatNumber(player.peakGain), FIELD_HELP.peakGain] as const]
    : []),
  [
    TEXT.card.internationalReputation,
    <Stars key="reputation" value={player.internationalReputation} />,
    FIELD_HELP.internationalReputation,
  ],
  [
    TEXT.card.learningSpeed,
    <Stars key="learning" value={player.learningSpeed} />,
    FIELD_HELP.learningSpeed,
  ],
  [RANGE_LABELS.retirementAge, TEXT.years(player.retirementAge), FIELD_HELP.retirementAge],
  [FLAG_LABELS.retiring, yesNo(player.retiring), FIELD_HELP.retiring],
  [LIST_LABELS.bodyType, codeName("bodyType", player.bodyType), FIELD_HELP.bodyType],
  [
    LIST_LABELS.developmentType,
    codeName("developmentType", player.developmentType),
    FIELD_HELP.developmentType,
  ],
  [
    LIST_LABELS.developmentStyle,
    codeName("developmentStyle", player.developmentStyle),
    FIELD_HELP.developmentStyle,
  ],
  [TEXT.card.height, TEXT.card.heightValue(player.height)],
  [TEXT.card.weight, TEXT.card.weightValue(player.weight)],
  [RANGE_LABELS.clubRating, optional(player.clubRating), FIELD_HELP.clubRating],
  ...clubFields(player),
  ...(player.loanedFromId === null
    ? []
    : [
        [
          TEXT.card.parentClubRating,
          optional(player.loanedFromRating),
          FIELD_HELP.clubRating,
        ] as const,
      ]),
  [FLAG_LABELS.nationalTeam, player.nationalTeamName ?? TEXT.card.no, FIELD_HELP.nationalTeam],
  [
    FILTER_SECTION_LABELS.traits,
    player.traits.length === 0
      ? TEXT.card.none
      : player.traits.map((trait) => FLAG_LABELS[trait]).join(", "),
    TEXT.traitsNote,
  ],
];

export const ProfileFacts = (props: {
  readonly player: Player;
  readonly showPotential: boolean;
}): JSX.Element => <Facts facts={profileFacts(props.player, props.showPotential)} />;

/**
 * The other position groups with the same best peak, as "OVR na pozycjach" names them, or undefined
 * without any: the side variants of the shown position's own group rate the same way and go unsaid.
 */
const samePeakNote = (others: readonly number[]): string | undefined =>
  others.length === 0 ? undefined : TEXT.card.samePeakAlso(others.map(ratingChoiceName));

/** His best peak and where it comes, when that position peaks above the preferred one. */
const bestPeak = (player: Player, showPotential: boolean, names: PositionNames): readonly Fact[] =>
  showPotential &&
  player.peak !== null &&
  player.bestPeak !== null &&
  player.bestPeakCode !== null &&
  player.bestPeak > player.peak
    ? [
        [
          TEXT.card.bestPeak,
          // The position first, so the badge ends the row in line with the other ratings' badges.
          <>
            <PositionName code={player.bestPeakCode} name={names.short(player.bestPeakCode)} />{" "}
            <AttributeValue value={player.bestPeak} />
          </>,
          HELP_TEXT.peakAtBest,
          samePeakNote(otherPeakChoices(player.peakByCode, player.bestPeak, player.bestPeakCode)),
        ],
      ]
    : [];

export const BestPeakFacts = (props: {
  readonly player: Player;
  readonly showPotential: boolean;
  readonly names: PositionNames;
}): JSX.Element | null => {
  const facts = bestPeak(props.player, props.showPotential, props.names);
  return facts.length === 0 ? null : (
    <div className="card-best-peak">
      <Facts facts={facts} />
    </div>
  );
};

/** Every attribute, in the game's groups. */
export const AttributeGroups = ({ player }: { readonly player: Player }): JSX.Element => (
  <div className="attribute-groups">
    {ATTRIBUTE_GROUPS.map(([group, attributes]) => (
      <section key={group} aria-labelledby={`group-${group}`}>
        <h3 id={`group-${group}`}>{ATTRIBUTE_GROUP_LABELS[group]}</h3>
        <Facts
          facts={attributes.map((name) => [
            ATTRIBUTE_LABELS[name],
            <AttributeValue key={name} value={player.attributes[name]} />,
          ])}
        />
      </section>
    ))}
  </div>
);

/** One big rating: its badge, its name, and the explanation behind its "?". */
const Score = (props: {
  readonly value: number;
  readonly label: string;
  readonly help: string | undefined;
  readonly helpLabel?: string;
  readonly warning?: string | null;
}): JSX.Element => {
  const badge = <AttributeValue value={props.value} />;
  return (
    <div className="score">
      <span className="score-badge">
        {props.warning === undefined || props.warning === null ? (
          badge
        ) : (
          <WarnedValue label={props.label} warning={props.warning}>
            {badge}
          </WarnedValue>
        )}
      </span>
      <span className="score-label">
        <span>{props.label}</span>
        {props.help === undefined ? null : (
          <FieldHelp label={props.helpLabel ?? props.label} text={props.help} />
        )}
      </span>
    </div>
  );
};

/** OVR, Potencjał and Szczyt: the potential, its warning and the peak hidden as before. */
export const ScoreStrip = (props: {
  readonly player: Player;
  readonly showPotential: boolean;
}): JSX.Element => {
  const { player, showPotential } = props;
  const warning =
    showPotential && player.peak !== null && player.peak < player.potential
      ? WARNING_TEXT.peakBelowPotential(player.potential)
      : null;
  return (
    <div className="card-scores">
      <Score value={player.overall} label={TEXT.columns.overall} help={FIELD_HELP.overall} />
      {showPotential ? (
        <Score
          value={player.potential}
          label={TEXT.card.potential}
          help={FIELD_HELP.potential}
          warning={warning}
        />
      ) : null}
      {showPotential && player.peak !== null ? (
        <Score
          value={player.peak}
          label={TEXT.card.peakLabel}
          helpLabel={TEXT.card.peak}
          help={TEXT.card.peakNote}
        />
      ) : null}
    </div>
  );
};
