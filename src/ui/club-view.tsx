// The club view (roadmap 98), shown with a career: the formations of the game's database ranked by the
// best eleven the user's squad can field in each, and that eleven.
import { useMemo, useState } from "react";
import type { Dispatch, JSX } from "react";
import { chosenFormation, fitOf, rankFormations, substitutesOf } from "../logic/best-eleven.ts";
import type { RankedFormation, SquadMember, Substitute } from "../logic/best-eleven.ts";
import type { CareerSummary } from "../logic/load-scout.ts";
import type { Player } from "../logic/players.ts";
import type { ScoutAction } from "../logic/scout-state.ts";
import { AttributeValue } from "./attribute-value.tsx";
import { HelpHeading } from "./field-help.tsx";
import { RadioField } from "./filter-form.tsx";
import { CLUB_TEXT } from "./text-club.ts";
import { REDUCED_MOTION_QUERY } from "./use-media-query.ts";

const VALUES = ["now", "peak"] as const;
const GOALKEEPER_CODE = 0;
type ValueKind = (typeof VALUES)[number];

interface ClubProps {
  readonly players: readonly Player[];
  readonly myTeamId: number;
  readonly career: CareerSummary;
  readonly showPotential: boolean;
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
 * The formations with their averages and differences; each name chooses the eleven shown under it, and
 * the outfield positions under it tell apart formations of one name.
 */
const FormationTable = (props: {
  ranked: readonly RankedFormation[];
  chosen: RankedFormation | undefined;
  onChoose: (formation: RankedFormation) => void;
  positionName: (code: number) => string;
}) => {
  const current = props.ranked.find((formation) => formation.current);
  return (
    <table className="formation-table">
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
          <tr key={formation.codes.join()}>
            <th scope="row">
              <button
                type="button"
                className="link-button"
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
  );
};

/**
 * The game lists a team's positions by code, from the goalkeeper and the right side (its team sheet:
 * BR, CPS, PŚO, ŚO, LŚO; owner, 2026-11-14), not in the order of the formation's row.
 */
const byGameOrder = (one: number, other: number): number => one - other;

const ELEVEN_TITLE_ID = "eleven-title";

/**
 * Brings the eleven, above the table, into view after a formation is chosen in it, so a press never
 * shows no change.
 */
const showEleven = (): void => {
  const heading = document.getElementById(ELEVEN_TITLE_ID);
  if (heading === null) return;
  const reduced = globalThis.matchMedia(REDUCED_MOTION_QUERY).matches;
  heading.scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" });
};

/** The chosen formation's eleven: each slot's position, player (his card on a press) and value. */
const ElevenList = (props: {
  formation: RankedFormation;
  names: ReadonlyMap<number, string>;
  positionName: (code: number) => string;
  dispatch: Dispatch<ScoutAction>;
}) => {
  const slots = [...props.formation.slots].sort((one, other) => byGameOrder(one.code, other.code));
  // A formation can hold a code twice (two centre-backs as one code): its place among that code keys it.
  const places = new Map<number, number>();
  const keyed = slots.map((slot) => {
    const place = places.get(slot.code) ?? 0;
    places.set(slot.code, place + 1);
    return { slot, key: `${String(slot.code)}-${String(place)}` };
  });
  return (
    <section aria-labelledby={ELEVEN_TITLE_ID}>
      <h3 id={ELEVEN_TITLE_ID}>{CLUB_TEXT.eleven(props.formation.name)}</h3>
      <ol className="eleven-list">
        {keyed.map(({ slot, key }) => (
          <li key={key}>
            <SlotPlayer {...props} slot={slot} />
          </li>
        ))}
      </ol>
    </section>
  );
};

/** A slot's position, its player (his card on a press) and his value there; "brak zawodnika" empty. */
const SlotPlayer = (props: {
  slot: { readonly code: number; readonly playerId: number | null; readonly value: number };
  names: ReadonlyMap<number, string>;
  positionName: (code: number) => string;
  dispatch: Dispatch<ScoutAction>;
}) => {
  const { code, playerId, value } = props.slot;
  return (
    <>
      <span className="eleven-position">{props.positionName(code)}</span>
      {playerId === null ? (
        <span>{CLUB_TEXT.noPlayer}</span>
      ) : (
        <>
          <button
            type="button"
            className="link-button"
            data-player-id={playerId}
            onClick={() => {
              props.dispatch({ type: "player-opened", id: playerId });
            }}
          >
            {props.names.get(playerId) ?? String(playerId)}
          </button>
          <AttributeValue value={value} />
        </>
      )}
    </>
  );
};

/** The squad players the eleven leaves out, each where he would fill in best (roadmap 129). */
const SubstituteList = (props: {
  substitutes: readonly Substitute[];
  names: ReadonlyMap<number, string>;
  positionName: (code: number) => string;
  dispatch: Dispatch<ScoutAction>;
}) => (
  <section aria-labelledby="substitutes-title">
    <h3 id="substitutes-title">{CLUB_TEXT.substitutes}</h3>
    {props.substitutes.length === 0 ? (
      <p>{CLUB_TEXT.noSubstitutes}</p>
    ) : (
      <ol className="eleven-list">
        {props.substitutes.map((substitute) => (
          <li key={substitute.playerId}>
            <SlotPlayer {...props} slot={substitute} />
          </li>
        ))}
      </ol>
    )}
  </section>
);

/** The chosen formation's eleven and the squad players it leaves out. */
const ChosenEleven = (props: {
  formation: RankedFormation;
  squad: readonly SquadMember[];
  names: ReadonlyMap<number, string>;
  positionName: (code: number) => string;
  dispatch: Dispatch<ScoutAction>;
}) => (
  <>
    <ElevenList {...props} />
    <SubstituteList {...props} substitutes={substitutesOf(props.squad, props.formation)} />
  </>
);

/** The club's formations and the chosen eleven, under the view's title. */
const ClubBoard = (props: {
  readonly kind: ValueKind;
  readonly onKind: (kind: ValueKind) => void;
  readonly showPotential: boolean;
  readonly formation: RankedFormation | undefined;
  readonly ranked: readonly RankedFormation[];
  readonly squad: readonly SquadMember[];
  readonly names: ReadonlyMap<number, string>;
  readonly onChoose: (picked: RankedFormation) => void;
  readonly positionName: (code: number) => string;
  readonly dispatch: Dispatch<ScoutAction>;
}): JSX.Element => (
  <section aria-labelledby="formations-title">
    <HelpHeading
      id="formations-title"
      title={CLUB_TEXT.formations}
      help={CLUB_TEXT.formationsHelp}
    />
    {props.showPotential ? (
      <RadioField
        legend={CLUB_TEXT.valueLegend}
        name="club-values"
        options={VALUES}
        labels={CLUB_TEXT.values}
        value={props.kind}
        onChange={props.onKind}
      />
    ) : null}
    {props.formation === undefined ? null : (
      <ChosenEleven
        formation={props.formation}
        squad={props.squad}
        names={props.names}
        positionName={props.positionName}
        dispatch={props.dispatch}
      />
    )}
    <FormationTable
      ranked={props.ranked}
      chosen={props.formation}
      onChoose={props.onChoose}
      positionName={props.positionName}
    />
  </section>
);

/** The club view: its formations and the chosen eleven. */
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
  const names = useMemo(
    () => new Map(players.map((player) => [player.id, player.name])),
    [players],
  );
  // The club's formation until another is chosen (owner, 2026-11-14), else the best one.
  const formation = chosenFormation(
    ranked,
    chosen ?? ranked.find((each) => each.current)?.codes ?? null,
  );
  return (
    <section className="view" aria-labelledby="club-view-title">
      <h2 id="club-view-title" className="view-heading" tabIndex={-1}>
        {CLUB_TEXT.title}
      </h2>
      <ClubBoard
        kind={kind}
        onKind={setKind}
        showPotential={showPotential}
        formation={formation}
        ranked={ranked}
        squad={squad}
        names={names}
        onChoose={(picked) => {
          setChosen(picked.codes);
          showEleven();
        }}
        positionName={props.positionName}
        dispatch={props.dispatch}
      />
    </section>
  );
};
