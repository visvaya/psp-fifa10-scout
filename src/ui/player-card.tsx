// The open player's card: beside the list on a wide screen, filling the screen above the tabs on a
// phone. Its header gives the face, name, position, club and country, then three big ratings, the
// actions, the note, the development chart and the folded sections.
import { useEffect, useRef, useState } from "react";
import type { Dispatch, JSX, ReactNode } from "react";
import type { CurrencyCode } from "../data/career-save.ts";
import { curveChart, ovrChart, withRetirement } from "../logic/curve-chart.ts";
import type { CurveChart } from "../logic/curve-chart.ts";
import { skillCurveId } from "../logic/overall-rating.ts";
import type { Curves } from "../logic/overall-rating.ts";
import type { OfferContext } from "../logic/offer.ts";
import type { PlayerNote } from "../logic/player-notes.ts";
import type { ProfileMode } from "../logic/player-rating.ts";
import type { Player } from "../logic/players.ts";
import type { ScoutAction } from "../logic/scout-state.ts";
import { CardSections } from "./card-folded.tsx";
import { BestPeakFacts, ScoreStrip } from "./card-sections.tsx";
import { CardActions } from "./watchlist-section.tsx";
import type { CardSectionId } from "./card-sections.tsx";
import { DevelopmentChart } from "./curve-chart.tsx";
import { FieldHelp } from "./field-help.tsx";
import {
  crestOf,
  flagOf,
  GameImage,
  kitsOf,
  useHasGameImages,
  usePortrait,
} from "./game-image.tsx";
import type { ImageName } from "./game-image.tsx";
import { Icon } from "./icon.tsx";
import { NoteSection } from "./note-section.tsx";
import { clubText } from "./player-list.tsx";
import { PositionName } from "./position-name.tsx";
import type { PositionNames } from "./position-name.tsx";
import { SigningFacts } from "./signing-facts.tsx";
import { NAV_TEXT } from "./text-navigation.ts";
import { TEXT } from "./text.ts";
import { FIELD_HELP } from "./text-help.ts";
import { PORTRAIT_TEXT } from "./text-portraits.ts";
import { useBackClose } from "./use-back-close.ts";
import { useEscapeClose } from "./use-card-focus.ts";

const CARD_TITLE_ID = "card-title";

/** The open player's development chart, projected from this season's age or his skill curve. */
const curveOf = (player: Player, curves: Curves) => {
  const { seasonAge, lastSeasonAge, overallByAge, retirementAge } = player;
  const { developmentStyle: style, developmentType: type } = player;
  if (overallByAge.length > 0)
    return withRetirement(ovrChart(overallByAge, seasonAge), lastSeasonAge, retirementAge);
  const id = skillCurveId(style, type);
  return withRetirement(curveChart(curves, id, seasonAge), lastSeasonAge, retirementAge);
};

/** The game's image before a name, or "brak" without a name. */
const imaged = (image: ImageName | null, name: string | null): ReactNode =>
  name === null ? (
    TEXT.card.none
  ) : (
    <>
      <GameImage image={image} />
      <span className="cut">{name}</span>
    </>
  );

const CardMarks = ({ shortlisted, watched }: { shortlisted: boolean; watched: boolean }) => (
  <span className="card-marks">
    {watched ? (
      <Icon name="star" size={16} className="mark star" label={TEXT.card.watched} />
    ) : null}
    {shortlisted ? (
      <Icon name="game" size={16} className="mark wish" label={TEXT.card.shortlisted} />
    ) : null}
  </span>
);

const ClubLine = ({ player }: { player: Player }) => {
  const club = clubText(player);
  const name = player.loanedFromId === null ? club : TEXT.card.onLoanAt(club);
  return (
    <>
      <div className="card-line">{imaged(crestOf(player.clubId), name)}</div>
      {player.loanedFromId === null ? null : (
        <div className="card-line">
          <span className="card-line-label">{TEXT.card.loanedFrom}</span>
          {imaged(crestOf(player.loanedFromId), player.loanedFromName)}
        </div>
      )}
    </>
  );
};

/** The name, position, age, club, country and kits beside the portrait. */
const CardIdentity = (props: {
  readonly player: Player;
  readonly names: PositionNames;
  readonly watched: boolean;
}): JSX.Element => {
  const { player } = props;
  const kits = kitsOf(player.clubId);
  return (
    <div className="card-ident">
      <h2 id={CARD_TITLE_ID} className="card-name" tabIndex={-1}>
        {player.name}
      </h2>
      <div className="card-line">
        <PositionName code={player.positionCode} name={props.names.short(player.positionCode)} />
        <span className="card-age">{TEXT.years(player.age)}</span>
        {FIELD_HELP.age === undefined ? null : (
          <FieldHelp label={TEXT.card.age} text={FIELD_HELP.age} />
        )}
        <CardMarks shortlisted={player.shortlisted} watched={props.watched} />
      </div>
      <ClubLine player={player} />
      <div className="card-line">
        {imaged(flagOf(player.nationalityId), player.nationalityName)}
      </div>
      {kits.length === 0 ? null : (
        <div className="card-line card-kits">
          <span className="visually-hidden">{TEXT.card.kits}</span>
          {kits.map((kit) => (
            <GameImage key={kit.names.join()} image={kit} />
          ))}
        </div>
      )}
    </div>
  );
};

/** The face, the identity and, on a wide screen, the close button. */
const CardHeader = (props: {
  readonly player: Player;
  readonly names: PositionNames;
  readonly watched: boolean;
  readonly wide: boolean;
  readonly onClose: () => void;
}): JSX.Element => {
  const { image, differences } = usePortrait(props.player);
  const hasImages = useHasGameImages();
  return (
    <>
      <div className="card-head">
        {hasImages ? (
          <div className="card-portrait">
            <GameImage image={image} />
          </div>
        ) : null}
        <CardIdentity player={props.player} names={props.names} watched={props.watched} />
        {props.wide ? (
          <button
            type="button"
            className="card-close"
            aria-label={TEXT.close}
            title={TEXT.close}
            onClick={props.onClose}
          >
            <Icon name="close" size={18} />
          </button>
        ) : null}
      </div>
      {differences === null ? null : (
        <p className="portrait-note">{PORTRAIT_TEXT.differences(differences)}</p>
      )}
    </>
  );
};

interface PlayerCardProps {
  player: Player;
  career: boolean;
  /** The currency money shows in, null without a career. */
  currency: CurrencyCode | null;
  /** The loaded game's development curves. */
  curves: Curves;
  /** The user's side of an offer; null without a career and for the user's own players. */
  offer: OfferContext | null;
  /** The player as an offer counts him: before signing, whatever values the card shows. */
  offerPlayer: Player;
  /** The profile the card shows (signed-list.ts). */
  profile: ProfileMode;
  showPotential: boolean;
  /** Position names in the chosen language. */
  names: PositionNames;
  /** Whether the player is on the own watchlist. */
  watched: boolean;
  /** The user's note on the player, undefined while there is none. */
  note: PlayerNote | undefined;
  /** The wide layout (beside the list); a phone's card fills the screen above the tabs. */
  wide?: boolean;
  /** The view whose back button the phone's card shows. */
  backLabel?: string;
  dispatch: Dispatch<ScoutAction>;
  onClose: () => void;
}

interface CardBodyProps extends PlayerCardProps {
  readonly wide: boolean;
  readonly chart: CurveChart | null;
  readonly noteOpen: boolean;
  readonly noteFor: number | null;
  readonly offerDeal: { readonly context: OfferContext; readonly currency: CurrencyCode } | null;
  readonly openSections: ReadonlySet<CardSectionId>;
  readonly onToggleSection: (id: CardSectionId, open: boolean) => void;
  readonly onAddNote: () => void;
}

const CardBody = (props: CardBodyProps): JSX.Element => {
  const { player, names, wide, onClose, showPotential, currency, offerDeal, dispatch } = props;
  return (
    <>
      <CardHeader
        player={player}
        names={names}
        watched={props.watched}
        wide={wide}
        onClose={onClose}
      />
      <ScoreStrip player={player} showPotential={showPotential} />
      <BestPeakFacts player={player} showPotential={showPotential} names={names} />
      <CardActions
        playerId={player.id}
        watched={props.watched}
        showNoteButton={!props.noteOpen}
        onAddNote={props.onAddNote}
        dispatch={dispatch}
      />
      {props.noteOpen ? (
        <NoteSection
          key={player.id}
          playerId={player.id}
          playerName={player.name}
          note={props.note}
          focus={props.noteFor === player.id}
          dispatch={dispatch}
        />
      ) : null}
      {props.chart === null ? null : (
        <DevelopmentChart key={player.id} name={player.name} chart={props.chart} />
      )}
      <SigningFacts
        before={props.offerPlayer}
        after={player}
        showPotential={showPotential}
        currency={currency}
        profile={props.profile}
      />
      <CardSections
        player={player}
        career={props.career}
        currency={currency}
        offer={offerDeal}
        offerPlayer={props.offerPlayer}
        showPotential={showPotential}
        names={names}
        openSections={props.openSections}
        onToggle={props.onToggleSection}
      />
    </>
  );
};

export const PlayerCard = (props: PlayerCardProps): JSX.Element => {
  const { player, currency, curves, offer, showPotential, onClose } = props;
  const wide = props.wide ?? true;
  const [openSections, setOpenSections] = useState<ReadonlySet<CardSectionId>>(
    () => new Set(["contract"]),
  );
  const [noteFor, setNoteFor] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  useBackClose(!wide, onClose);
  useEscapeClose(onClose);
  const shownPlayer = useRef(player.id);
  useEffect(() => {
    if (shownPlayer.current !== player.id) {
      shownPlayer.current = player.id;
      scrollRef.current?.scrollTo({ top: 0 });
    }
  });
  const onToggleSection = (id: CardSectionId, open: boolean) => {
    setOpenSections((previous) => {
      const next = new Set(previous);
      if (open) next.add(id);
      else next.delete(id);
      return next;
    });
  };
  const chart = showPotential ? curveOf(player, curves) : null;
  const offerDeal =
    offer !== null && currency !== null && props.offerPlayer.wage !== null
      ? { context: offer, currency }
      : null;
  return (
    <aside className={wide ? "card card-panel" : "card"} aria-labelledby={CARD_TITLE_ID}>
      {wide ? null : (
        <button type="button" className="card-back" onClick={onClose}>
          <Icon name="back" size={20} />
          <span>{props.backLabel ?? NAV_TEXT.players}</span>
        </button>
      )}
      <div className="card-scroll" ref={scrollRef}>
        <div className="card-sheet">
          <CardBody
            {...props}
            wide={wide}
            chart={chart}
            noteOpen={props.note !== undefined || noteFor === player.id}
            noteFor={noteFor}
            offerDeal={offerDeal}
            openSections={openSections}
            onToggleSection={onToggleSection}
            onAddNote={() => {
              setNoteFor(player.id);
            }}
          />
        </div>
      </div>
    </aside>
  );
};
