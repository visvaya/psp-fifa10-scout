// All the user's notes on players, newest change first, in the notes view. A player of the loaded
// database opens his card over the view; one the database lacks shows his stored name or id, and his
// note can be removed here, after a question, since no card of his opens.
import { useEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, JSX } from "react";
import { notePreview, notesNewestFirst } from "../logic/player-notes.ts";
import type { PlayerNote } from "../logic/player-notes.ts";
import type { Player } from "../logic/players.ts";
import type { ScoutAction } from "../logic/scout-state.ts";
import { ConfirmQuestion } from "./confirm-question.tsx";
import { useFocusAfterRemoval } from "./use-focus-after-removal.ts";
import { Face } from "./player-face.tsx";
import { NOTES_TEXT } from "./text-notes.ts";
import { Icon } from "./icon.tsx";
import { MessageBox } from "./message-box.tsx";

/** The note's first line and when it last changed. */
const NoteBody = ({ note }: { readonly note: PlayerNote }): JSX.Element => (
  <>
    <div className="note-line">{NOTES_TEXT.preview(notePreview(note.text))}</div>
    <time className="card-line-label" dateTime={note.changedAt}>
      {NOTES_TEXT.changed(note.changedAt)}
    </time>
  </>
);

/** A player the database lacks: his stored name and a button that removes his note after a question. */
const MissingPlayer = (props: {
  readonly note: PlayerNote;
  readonly name: string;
  readonly onRemove: () => void;
}): JSX.Element => {
  const { note, name, onRemove } = props;
  const [asking, setAsking] = useState(false);
  const remove = useRef<HTMLButtonElement>(null);
  // "Anuluj" gives the focus back to the remove button, which comes back with the answer.
  const cancelled = useRef(false);
  useEffect(() => {
    if (!asking && cancelled.current) remove.current?.focus();
    cancelled.current = false;
  }, [asking]);
  return (
    <>
      <span className="face" aria-hidden="true" />
      <div className="item-main">
        <strong className="who">{name}</strong>
        <NoteBody note={note} />
        {asking ? (
          <div className="note-remove">
            <ConfirmQuestion
              question={NOTES_TEXT.removeQuestion(name)}
              confirmLabel={NOTES_TEXT.remove}
              onAnswer={(confirmed) => {
                if (confirmed) {
                  onRemove();
                } else {
                  cancelled.current = true;
                  setAsking(false);
                }
              }}
            />
          </div>
        ) : null}
      </div>
      {asking ? null : (
        <button
          ref={remove}
          type="button"
          className="icon"
          aria-label={NOTES_TEXT.removeLabel(name)}
          onClick={() => {
            setAsking(true);
          }}
        >
          <Icon name="trash" size={20} />
        </button>
      )}
    </>
  );
};

/** A player of the loaded database: his face, name and note; his name opens his card. */
const KnownPlayer = (props: {
  readonly note: PlayerNote;
  readonly player: Player;
  readonly dispatch: Dispatch<ScoutAction>;
}): JSX.Element => (
  <>
    <Face player={props.player} />
    <div className="item-main">
      <button
        type="button"
        className="who"
        // Where the card returns focus (player-card.tsx): this view comes before the list's rows.
        data-player-id={props.note.playerId}
        onClick={() => {
          props.dispatch({ type: "player-opened", id: props.note.playerId });
        }}
      >
        {props.player.name}
      </button>
      <NoteBody note={props.note} />
    </div>
  </>
);

const NotesList = (props: {
  readonly notes: readonly PlayerNote[];
  readonly players: readonly Player[];
  readonly openPlayerId: number | null;
  readonly dispatch: Dispatch<ScoutAction>;
}): JSX.Element => {
  const { notes, players, openPlayerId, dispatch } = props;
  const playerOf = useMemo(
    () => new Map(players.map((player) => [player.id, player] as const)),
    [players],
  );
  const { list, empty, removedAt } = useFocusAfterRemoval();
  if (notes.length === 0)
    return (
      <MessageBox kind="neutral" icon="notes">
        <p ref={empty} tabIndex={-1}>
          {NOTES_TEXT.empty}
        </p>
      </MessageBox>
    );
  return (
    <ul ref={list} className="paper">
      {notesNewestFirst(notes).map((note, index) => {
        const player = playerOf.get(note.playerId);
        const name = note.name ?? NOTES_TEXT.unknownPlayer(note.playerId);
        return (
          <li
            key={note.playerId}
            className={note.playerId === openPlayerId ? "item item-open" : "item"}
          >
            {player === undefined ? (
              <MissingPlayer
                note={note}
                name={name}
                onRemove={() => {
                  removedAt.current = index;
                  dispatch({ type: "note-removed", id: note.playerId });
                }}
              />
            ) : (
              <KnownPlayer note={note} player={player} dispatch={dispatch} />
            )}
          </li>
        );
      })}
    </ul>
  );
};

export const NotesView = (props: {
  readonly notes: readonly PlayerNote[];
  readonly players: readonly Player[];
  readonly openPlayerId: number | null;
  readonly dispatch: Dispatch<ScoutAction>;
}): JSX.Element => (
  <section className="view" aria-labelledby="notes-view-title">
    <h2 id="notes-view-title" className="view-heading" tabIndex={-1}>
      {NOTES_TEXT.title}
    </h2>
    <NotesList
      notes={props.notes}
      players={props.players}
      openPlayerId={props.openPlayerId}
      dispatch={props.dispatch}
    />
  </section>
);
