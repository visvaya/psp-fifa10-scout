// A player's face in a row or on the pitch: the game's portrait, or its dark box while the pack
// lacks one or no graphics are loaded.
import type { JSX } from "react";
import type { Player } from "../logic/players.ts";
import { PortraitSlot } from "./game-image.tsx";

export const Face = ({ player }: { readonly player: Player }): JSX.Element => (
  <span className="face" aria-hidden="true">
    <PortraitSlot player={player} />
  </span>
);
