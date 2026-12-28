// The card's actions: adding the player to the own watchlist (or taking him off it) and adding a note.
import type { Dispatch, JSX } from "react";
import type { ScoutAction } from "../logic/scout-state.ts";
import { FieldHelp } from "./field-help.tsx";
import { Icon } from "./icon.tsx";
import { NOTES_TEXT } from "./text-notes.ts";
import { WATCHLIST_TEXT } from "./text-watchlist.ts";
import { HELP_TEXT } from "./text-help.ts";

/** "Dodaj do listy" (quiet "Na twojej liście" when listed) and "Dodaj notatkę". */
export const CardActions = (props: {
  readonly playerId: number;
  readonly watched: boolean;
  readonly showNoteButton: boolean;
  readonly onAddNote: () => void;
  readonly dispatch: Dispatch<ScoutAction>;
}): JSX.Element => (
  <div className="card-actions">
    <div className="card-action-watch">
      <button
        type="button"
        className={props.watched ? "button card-action soft" : "button card-action primary"}
        onClick={() => {
          props.dispatch(
            props.watched
              ? { type: "watch-removed", id: props.playerId }
              : { type: "watch-added", id: props.playerId, addedAt: new Date().toISOString() },
          );
        }}
      >
        <Icon name={props.watched ? "star" : "starline"} size={18} />
        {props.watched ? WATCHLIST_TEXT.listed : WATCHLIST_TEXT.add}
      </button>
      <FieldHelp label={WATCHLIST_TEXT.title} text={HELP_TEXT.watchlist} />
    </div>
    {props.showNoteButton ? (
      <button type="button" className="button card-action soft" onClick={props.onAddNote}>
        <Icon name="note" size={18} />
        {NOTES_TEXT.add}
      </button>
    ) : null}
  </div>
);
