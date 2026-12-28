// The wish list view: the own list in the tool and, with a career save, the game's shortlist, one at a
// time. A player of the loaded database opens his card over the view; one the database lacks shows his id.
import { useState } from "react";
import type { Dispatch, JSX } from "react";
import type { Player } from "../logic/players.ts";
import type { ScoutAction } from "../logic/scout-state.ts";
import { listedPlayers } from "../logic/watchlist.ts";
import type { WatchEntry } from "../logic/watchlist.ts";
import { AttributeValue } from "./attribute-value.tsx";
import { Face } from "./player-face.tsx";
import { crestOf, GameImage } from "./game-image.tsx";
import { Icon } from "./icon.tsx";
import { MessageBox } from "./message-box.tsx";
import { clubText } from "./player-list.tsx";
import { PositionName } from "./position-name.tsx";
import { Segmented } from "./segmented.tsx";
import { useFocusAfterRemoval } from "./use-focus-after-removal.ts";
import { LIST_MEMBERSHIP_LABELS } from "./text-choices.ts";
import { NOTES_TEXT } from "./text-notes.ts";
import { TEXT } from "./text.ts";
import { WATCHLIST_TEXT } from "./text-watchlist.ts";

const LISTS = ["tool", "game"] as const;

/** Under the player's name: his position and age, then his club with its crest. */
const PlayerLine = ({ player }: { readonly player: Player }): JSX.Element => (
  <>
    <div className="item-sub">
      <PositionName code={player.positionCode} name={player.positionName} />
      <span>{TEXT.years(player.age)}</span>
    </div>
    <div className="item-sub">
      <GameImage image={crestOf(player.clubId)} />
      <span className="cut">{clubText(player)}</span>
    </div>
  </>
);

/** The OVR, and with the potential shown the peak, each under its label. */
const Ratings = ({
  player,
  showPotential,
}: {
  readonly player: Player;
  readonly showPotential: boolean;
}): JSX.Element => (
  <span className="item-badges">
    <span className="card-line-label">{TEXT.columns.overall}</span>
    <AttributeValue value={player.overall} />
    {showPotential && player.peak !== null ? (
      <>
        <span className="card-line-label">{TEXT.columns.peak}</span>
        <AttributeValue value={player.peak} />
      </>
    ) : null}
  </span>
);

/** One row of a list: face, name, player details and OVR. A player the database lacks has no card to
 * take him off the own list, so his row there has a remove button. */
const WatchRow = (props: {
  readonly id: number;
  readonly player: Player | undefined;
  readonly open: boolean;
  readonly showPotential: boolean;
  readonly onOpen: (id: number) => void;
  readonly onRemove: ((id: number) => void) | null;
}): JSX.Element => {
  const { id, player, onRemove } = props;
  const name = player?.name ?? NOTES_TEXT.unknownPlayer(id);
  return (
    <li className={props.open ? "item item-open" : "item"}>
      {player === undefined ? (
        <span className="face" aria-hidden="true" />
      ) : (
        <Face player={player} />
      )}
      <div className="item-main">
        {player === undefined ? (
          <strong className="who">{name}</strong>
        ) : (
          <button
            type="button"
            className="who"
            data-player-id={id}
            onClick={() => {
              props.onOpen(id);
            }}
          >
            {name}
          </button>
        )}
        {player === undefined ? null : <PlayerLine player={player} />}
      </div>
      {player === undefined ? null : (
        <Ratings player={player} showPotential={props.showPotential} />
      )}
      {player !== undefined || onRemove === null ? null : (
        <button
          type="button"
          className="icon"
          aria-label={WATCHLIST_TEXT.removeLabel(name)}
          onClick={() => {
            onRemove(id);
          }}
        >
          <Icon name="trash" size={20} />
        </button>
      )}
    </li>
  );
};

export const WatchlistView = (props: {
  readonly watchlist: readonly WatchEntry[];
  readonly players: readonly Player[];
  /** A career save is loaded, so the game's shortlist is known. */
  readonly career: boolean;
  readonly showPotential: boolean;
  readonly openPlayerId: number | null;
  readonly dispatch: Dispatch<ScoutAction>;
}): JSX.Element => {
  const { watchlist, players, career, dispatch } = props;
  const [which, setWhich] = useState<(typeof LISTS)[number]>("tool");
  const { list, empty, removedAt } = useFocusAfterRemoval();
  const shown = career ? which : "tool";
  const listed = listedPlayers(shown, watchlist, players);
  return (
    <section className="view" aria-labelledby="watchlist-view-title">
      <h2 id="watchlist-view-title" className="view-heading" tabIndex={-1}>
        {WATCHLIST_TEXT.viewTitle}
      </h2>
      {career ? (
        <Segmented
          label={WATCHLIST_TEXT.switchLegend}
          options={LISTS}
          labels={LIST_MEMBERSHIP_LABELS}
          value={shown}
          onChange={setWhich}
        />
      ) : null}
      {listed.length === 0 ? (
        <MessageBox kind="neutral" icon="starline">
          <p ref={empty} tabIndex={-1}>
            {shown === "game" ? WATCHLIST_TEXT.emptyGame : WATCHLIST_TEXT.emptyTool}
          </p>
        </MessageBox>
      ) : (
        <ul ref={list} className="paper">
          {listed.map(({ id, player }, index) => (
            <WatchRow
              key={id}
              id={id}
              player={player}
              open={id === props.openPlayerId}
              showPotential={props.showPotential}
              onOpen={(playerId) => {
                dispatch({ type: "player-opened", id: playerId });
              }}
              onRemove={
                shown === "tool"
                  ? (playerId) => {
                      removedAt.current = index;
                      dispatch({ type: "watch-removed", id: playerId });
                    }
                  : null
              }
            />
          ))}
        </ul>
      )}
    </section>
  );
};
