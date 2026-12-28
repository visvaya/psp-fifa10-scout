// The open player's card: finds the open player in the shown list and gives the card what it shows.
import { useCallback } from "react";
import type { Dispatch, JSX } from "react";
import { shownCurrency } from "../logic/currency.ts";
import { inClub } from "../logic/filter-players.ts";
import type { OfferContext } from "../logic/offer.ts";
import type { Player } from "../logic/players.ts";
import { profileModeOf } from "../logic/signed-list.ts";
import type { ScoutAction, ScoutState } from "../logic/scout-state.ts";
import { PlayerCard } from "./player-card.tsx";
import type { PositionNames } from "./position-name.tsx";
import { NAV_TEXT } from "./text-navigation.ts";

/** The user's side of an offer for a player: none without a career and for his own players. */
const offerFor = ({ myTeamId, career }: ScoutState, player: Player): OfferContext | null =>
  myTeamId !== null && inClub(player, myTeamId) ? null : (career?.offer ?? null);

/** The player as an offer counts him: before the transfer, whatever values the list shows. */
const beforeSigning = ({ players }: ScoutState, player: Player): Player =>
  players?.find((candidate) => candidate.id === player.id) ?? player;

/** The view's name, which the phone card's back button carries. */
const backLabelOf = (view: ScoutState["view"]): string =>
  view === "notes"
    ? NAV_TEXT.notes
    : view === "watchlist"
      ? NAV_TEXT.watchlist
      : view === "club"
        ? NAV_TEXT.club
        : NAV_TEXT.players;

export const OpenCard = (props: {
  readonly state: ScoutState;
  readonly players: readonly Player[] | undefined;
  readonly names: PositionNames;
  readonly wide: boolean;
  readonly dispatch: Dispatch<ScoutAction>;
}): JSX.Element | null => {
  const { state, names, dispatch, wide } = props;
  const close = useCallback(() => {
    dispatch({ type: "player-closed" });
  }, [dispatch]);
  const openPlayer = props.players?.find((player) => player.id === state.openPlayerId);
  return openPlayer === undefined ? null : (
    <PlayerCard
      player={openPlayer}
      names={names}
      career={state.myTeamId !== null}
      currency={shownCurrency(state)}
      curves={state.curves}
      offer={offerFor(state, openPlayer)}
      offerPlayer={beforeSigning(state, openPlayer)}
      profile={profileModeOf(state)}
      showPotential={state.showPotential}
      watched={state.watchlist.some((entry) => entry.playerId === openPlayer.id)}
      note={state.notes.find((note) => note.playerId === openPlayer.id)}
      wide={wide}
      backLabel={backLabelOf(state.view)}
      dispatch={dispatch}
      onClose={close}
    />
  );
};
