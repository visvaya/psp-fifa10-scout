// The club view of the main area: today's players, whatever profile the list shows.
import type { Dispatch, JSX } from "react";
import type { CareerSummary } from "../logic/load-scout.ts";
import type { Player } from "../logic/players.ts";
import type { ScoutAction, ScoutState } from "../logic/scout-state.ts";
import { ClubView } from "./club-view.tsx";

export const ClubPage = (props: {
  readonly state: ScoutState;
  readonly list: { readonly players: readonly Player[] };
  readonly club: { readonly myTeamId: number; readonly career: CareerSummary };
  readonly positionName: (code: number) => string;
  readonly dispatch: Dispatch<ScoutAction>;
}): JSX.Element => (
  <ClubView
    // Today's players, whatever profile the list shows; no game language changes a player's name.
    players={props.state.players ?? props.list.players}
    myTeamId={props.club.myTeamId}
    career={props.club.career}
    showPotential={props.state.showPotential}
    openPlayerId={props.state.openPlayerId}
    positionName={props.positionName}
    dispatch={props.dispatch}
  />
);
