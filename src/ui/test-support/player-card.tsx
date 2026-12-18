// The player card as static HTML, for the tests of its parts.
import { renderToStaticMarkup } from "react-dom/server";
import type { GraphicsPack } from "../../data/game-graphics.ts";
import { TODAY } from "../../logic/player-rating.ts";
import type { Player } from "../../logic/players.ts";
import { GameImages } from "../game-image.tsx";
import { PlayerCard } from "../player-card.tsx";
import type { PositionNames } from "../position-name.tsx";

export const cardHtml = (
  player: Player,
  names: PositionNames,
  {
    graphics = null,
    approximate = false,
    showPotential = false,
  }: { graphics?: GraphicsPack | null; approximate?: boolean; showPotential?: boolean } = {},
): string =>
  renderToStaticMarkup(
    <GameImages pack={graphics} approximate={approximate}>
      <PlayerCard
        player={player}
        career={false}
        currency={null}
        curves={new Map()}
        offer={null}
        offerPlayer={player}
        profile={TODAY}
        showPotential={showPotential}
        names={names}
        watched={false}
        note={undefined}
        dispatch={() => undefined}
        onClose={() => undefined}
      />
    </GameImages>,
  );
