// The club view (roadmap 98), shown with a career: the formations of the game's database ranked by the
// best eleven the user's squad can field in each, that eleven on a pitch and the substitutes beside it.
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, JSX, RefObject } from "react";
import { chosenFormation, fitOf, rankFormations, substitutesOf } from "../logic/best-eleven.ts";
import type { RankedFormation, SquadMember, Substitute } from "../logic/best-eleven.ts";
import type { CareerSummary } from "../logic/load-scout.ts";
import { isCrowded, pitchPlaces } from "../logic/pitch-place.ts";
import type { Player } from "../logic/players.ts";
import type { ScoutAction } from "../logic/scout-state.ts";
import { AttributeValue } from "./attribute-value.tsx";
import { HelpHeading } from "./field-help.tsx";
import { Face } from "./player-face.tsx";
import { PositionName } from "./position-name.tsx";
import { rootFontPx } from "./rem.ts";
import { Segmented } from "./segmented.tsx";
import { CLUB_TEXT } from "./text-club.ts";
import { REDUCED_MOTION_QUERY } from "./use-media-query.ts";

const VALUES = ["now", "peak"] as const;
const GOALKEEPER_CODE = 0;
const ELEVEN_TITLE_ID = "eleven-title";
type ValueKind = (typeof VALUES)[number];

interface ClubProps {
  readonly players: readonly Player[];
  readonly myTeamId: number;
  readonly career: CareerSummary;
  readonly showPotential: boolean;
  readonly openPlayerId: number | null;
  /** Position abbreviations in the chosen language. */
  readonly positionName: (code: number) => string;
  readonly dispatch: Dispatch<ScoutAction>;
}

/** The players at the user's club now, valued by OVR or by peak at each code, a tie by fitOf. */
const squadOf = (players: readonly Player[], myTeamId: number, kind: ValueKind) =>
  players
    .filter((player) => player.clubId === myTeamId)
    .map((player): SquadMember => ({
      id: player.id,
      valueAt: (code) =>
        (kind === "peak" ? player.peakByCode[code] : player.overallByCode[code]) ?? 0,
      fitAt: fitOf(player),
    }));

/**
 * The formations with their averages and differences; each name chooses the eleven shown on the pitch,
 * and the outfield positions under it tell apart formations of one name.
 */
const FormationTable = (props: {
  readonly ranked: readonly RankedFormation[];
  readonly chosen: RankedFormation | undefined;
  readonly onChoose: (formation: RankedFormation) => void;
  readonly positionName: (code: number) => string;
}): JSX.Element => {
  const current = props.ranked.find((formation) => formation.current);
  return (
    <section className="paper club-panel" aria-labelledby="formations-title">
      <HelpHeading
        id="formations-title"
        title={CLUB_TEXT.formations}
        help={CLUB_TEXT.formationsHelp}
      />
      <table className="forms">
        <caption className="visually-hidden">{CLUB_TEXT.table}</caption>
        <thead>
          <tr>
            <th scope="col">{CLUB_TEXT.formation}</th>
            <th scope="col">{CLUB_TEXT.average}</th>
            <th scope="col">{CLUB_TEXT.difference}</th>
          </tr>
        </thead>
        <tbody>
          {props.ranked.map((formation) => (
            <tr key={formation.codes.join()} className={formation === props.chosen ? "on" : ""}>
              <th scope="row">
                <button
                  type="button"
                  className="sort-button"
                  aria-pressed={formation === props.chosen}
                  onClick={() => {
                    props.onChoose(formation);
                  }}
                >
                  {CLUB_TEXT.name(formation.name, formation.current)}
                </button>
                <span className="formation-codes">
                  {formation.codes
                    .filter((code) => code !== GOALKEEPER_CODE)
                    .sort(byGameOrder)
                    .map(props.positionName)
                    .join(" ")}
                </span>
              </th>
              <td>{CLUB_TEXT.average1(formation.average)}</td>
              <td>
                {current === undefined
                  ? "–"
                  : CLUB_TEXT.difference1(formation.average - current.average)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
};

/**
 * The game lists a team's positions by code, from the goalkeeper and the right side (its team sheet:
 * BR, CPS, PŚO, ŚO, LŚO; owner, 2026-11-14), not in the order of the formation's row.
 */
const byGameOrder = (one: number, other: number): number => one - other;

/** Brings the eleven into view after a formation is chosen, so a press never shows no change. */
const showEleven = (): void => {
  const heading = document.getElementById(ELEVEN_TITLE_ID);
  if (heading === null) return;
  const reduced = globalThis.matchMedia(REDUCED_MOTION_QUERY).matches;
  heading.scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" });
};

/** A slot's button: face, rating, name and position code; an empty place names its position. */
const PitchPlayer = (props: {
  readonly code: number;
  readonly playerId: number | null;
  readonly value: number;
  readonly player: Player | undefined;
  readonly positionName: (code: number) => string;
  readonly dispatch: Dispatch<ScoutAction>;
}): JSX.Element => {
  const { code, playerId, value, player, dispatch } = props;
  if (playerId === null)
    return (
      <span className="pitch-empty">{`${props.positionName(code)} ${CLUB_TEXT.noPlayer}`}</span>
    );
  const name = player?.name ?? String(playerId);
  return (
    <button
      type="button"
      data-player-id={playerId}
      onClick={() => {
        dispatch({ type: "player-opened", id: playerId });
      }}
    >
      {player === undefined ? (
        <span className="face" aria-hidden="true" />
      ) : (
        <Face player={player} />
      )}
      <AttributeValue value={value} />
      <span className="cut" aria-hidden="true">
        {player?.initialName ?? name}
      </span>
      <span className="visually-hidden">{name}</span>
      <small>{props.positionName(code)}</small>
    </button>
  );
};

/** The root font size from which the pitch's places would crowd the players (125 % text). */
const PLAIN_FROM_PX = 20;

const isTextEnlarged = (): boolean =>
  typeof document !== "undefined" && rootFontPx() >= PLAIN_FROM_PX;

/** Whether the text is that large, also when it changes while the pitch shows: its height is in rem. */
const useEnlargedText = (pitch: RefObject<HTMLElement | null>): boolean => {
  const [enlarged, setEnlarged] = useState(isTextEnlarged);
  useLayoutEffect(() => {
    if (pitch.current === null) return undefined;
    const observer = new ResizeObserver(() => {
      setEnlarged(isTextEnlarged());
    });
    observer.observe(pitch.current);
    return () => {
      observer.disconnect();
    };
  }, [pitch]);
  return enlarged;
};

/** The chosen formation's eleven on a vertical pitch, the goalkeeper at the bottom. */
const Pitch = (props: {
  readonly formation: RankedFormation;
  readonly playerOf: ReadonlyMap<number, Player>;
  readonly openPlayerId: number | null;
  readonly positionName: (code: number) => string;
  readonly dispatch: Dispatch<ScoutAction>;
}): JSX.Element => {
  const slots = [...props.formation.slots].sort((one, other) => byGameOrder(one.code, other.code));
  const places = pitchPlaces(slots.map((slot) => slot.code));
  const pitch = useRef<HTMLDivElement>(null);
  // Where the absolute places would crowd the players: a plain list instead.
  const plain = useEnlargedText(pitch) || isCrowded(places);
  return (
    <div ref={pitch} className={plain ? "pitch pitch-plain" : "pitch"}>
      <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
        <path
          d="M4 -10V97H96V-10M27 97V82H73V97M4 20H96"
          fill="none"
          stroke="currentColor"
          strokeOpacity={0.28}
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <ol className="eleven-list" aria-label={CLUB_TEXT.eleven(props.formation.name)}>
        {slots.map((slot, index) => {
          const place = places[index] ?? { x: 50, y: 88 };
          const open = props.openPlayerId !== null && slot.playerId === props.openPlayerId;
          return (
            // A formation can hold a code twice (two centre-backs as one code), a place on the pitch once.
            <li
              key={`${String(place.x)}-${String(place.y)}`}
              className={open ? "pitch-open" : undefined}
              style={
                plain ? undefined : { left: `${String(place.x)}%`, top: `${String(place.y)}%` }
              }
            >
              <PitchPlayer
                code={slot.code}
                playerId={slot.playerId}
                value={slot.value}
                player={slot.playerId === null ? undefined : props.playerOf.get(slot.playerId)}
                positionName={props.positionName}
                dispatch={props.dispatch}
              />
            </li>
          );
        })}
      </ol>
    </div>
  );
};

/** A substitute: face, name, the position he would fill and his value there. */
const SubstituteRow = (props: {
  readonly substitute: Substitute;
  readonly player: Player | undefined;
  readonly open: boolean;
  readonly positionName: (code: number) => string;
  readonly dispatch: Dispatch<ScoutAction>;
}): JSX.Element => {
  const { substitute, player, dispatch } = props;
  return (
    <li className={props.open ? "item item-open" : "item"}>
      {player === undefined ? (
        <span className="face" aria-hidden="true" />
      ) : (
        <Face player={player} />
      )}
      <div className="item-main">
        <button
          type="button"
          className="who"
          data-player-id={substitute.playerId}
          onClick={() => {
            dispatch({ type: "player-opened", id: substitute.playerId });
          }}
        >
          {player?.name ?? String(substitute.playerId)}
        </button>
        <div className="item-sub">
          <PositionName code={substitute.code} name={props.positionName(substitute.code)} />
        </div>
      </div>
      <AttributeValue value={substitute.value} />
    </li>
  );
};

/** The squad players the eleven leaves out, each where he would fill in best (roadmap 129). */
const SubstituteList = (props: {
  readonly substitutes: readonly Substitute[];
  readonly playerOf: ReadonlyMap<number, Player>;
  readonly openPlayerId: number | null;
  readonly positionName: (code: number) => string;
  readonly dispatch: Dispatch<ScoutAction>;
}): JSX.Element => (
  <section className="paper club-panel" aria-labelledby="substitutes-title">
    <h3 id="substitutes-title">{CLUB_TEXT.substitutes}</h3>
    {props.substitutes.length === 0 ? (
      <p className="club-note muted">{CLUB_TEXT.noSubstitutes}</p>
    ) : (
      <ul>
        {props.substitutes.map((substitute) => (
          <SubstituteRow
            key={substitute.playerId}
            substitute={substitute}
            player={props.playerOf.get(substitute.playerId)}
            open={props.openPlayerId !== null && substitute.playerId === props.openPlayerId}
            positionName={props.positionName}
            dispatch={props.dispatch}
          />
        ))}
      </ul>
    )}
  </section>
);

/** The pitch and the two side panels: the formation table and the substitutes. */
const ClubBoard = (props: {
  readonly formation: RankedFormation | undefined;
  readonly ranked: readonly RankedFormation[];
  readonly squad: readonly SquadMember[];
  readonly playerOf: ReadonlyMap<number, Player>;
  readonly openPlayerId: number | null;
  readonly positionName: (code: number) => string;
  readonly onChoose: (picked: RankedFormation) => void;
  readonly dispatch: Dispatch<ScoutAction>;
}): JSX.Element => {
  const { formation } = props;
  return (
    <div className="club-board">
      {formation === undefined ? null : (
        <section aria-labelledby={ELEVEN_TITLE_ID}>
          <h3 id={ELEVEN_TITLE_ID}>{CLUB_TEXT.eleven(formation.name)}</h3>
          <Pitch
            formation={formation}
            playerOf={props.playerOf}
            openPlayerId={props.openPlayerId}
            positionName={props.positionName}
            dispatch={props.dispatch}
          />
        </section>
      )}
      <div className="club-side">
        <FormationTable
          ranked={props.ranked}
          chosen={formation}
          onChoose={props.onChoose}
          positionName={props.positionName}
        />
        {formation === undefined ? null : (
          <SubstituteList
            substitutes={substitutesOf(props.squad, formation)}
            playerOf={props.playerOf}
            openPlayerId={props.openPlayerId}
            positionName={props.positionName}
            dispatch={props.dispatch}
          />
        )}
      </div>
    </div>
  );
};

/** The club view: the chosen eleven on the pitch, the formations and the substitutes beside it. */
export const ClubView = (props: ClubProps): JSX.Element => {
  const { players, myTeamId, career, showPotential } = props;
  const [kind, setKind] = useState<ValueKind>("now");
  // The codes, not the place in the ranking: another value kind can reorder the formations.
  const [chosen, setChosen] = useState<readonly number[] | null>(null);
  const shownKind = showPotential ? kind : "now";
  const squad = useMemo(
    () => squadOf(players, myTeamId, shownKind),
    [players, myTeamId, shownKind],
  );
  const ranked = useMemo(
    () => rankFormations(squad, career.formations, career.formationCodes),
    [squad, career],
  );
  const playerOf = useMemo(
    () => new Map(players.map((player) => [player.id, player] as const)),
    [players],
  );
  // The club's formation until another is chosen (owner, 2026-11-14), else the best one.
  const formation = chosenFormation(
    ranked,
    chosen ?? ranked.find((each) => each.current)?.codes ?? null,
  );
  return (
    <section className="view club" aria-labelledby="club-view-title">
      <div className="club-top">
        <h2 id="club-view-title" className="view-heading" tabIndex={-1}>
          {CLUB_TEXT.title}
        </h2>
        <span>{career.clubName}</span>
        {showPotential ? (
          <Segmented
            label={CLUB_TEXT.valueLegend}
            options={VALUES}
            labels={CLUB_TEXT.values}
            value={shownKind}
            onChange={setKind}
          />
        ) : null}
      </div>
      <ClubBoard
        formation={formation}
        ranked={ranked}
        squad={squad}
        playerOf={playerOf}
        openPlayerId={props.openPlayerId}
        positionName={props.positionName}
        onChoose={(picked) => {
          setChosen(picked.codes);
          showEleven();
        }}
        dispatch={props.dispatch}
      />
    </section>
  );
};
