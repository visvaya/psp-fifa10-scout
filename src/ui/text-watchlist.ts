// The texts of the own watchlist on the player card (watchlist-section.tsx) and of the wish list view
// (watchlist-view.tsx), a part of the UI texts beside text.ts. The list is named to tell it from the game's wish list.
import { pl } from "./typeset.ts";

export const WATCHLIST_TEXT = {
  title: pl`Twoja lista w narzędziu`,
  add: pl`Dodaj do twojej listy w narzędziu`,
  remove: pl`Usuń z twojej listy w narzędziu`,
  /** The navigation item and the title of the view with both lists. */
  viewTitle: pl`Lista życzeń`,
  /** The legend of the switch between the lists, shown with a career save. */
  switchLegend: pl`Pokaż listę`,
  emptyTool: pl`Twoja lista w narzędziu jest pusta. Zawodnika dodasz na jego karcie.`,
  emptyGame: pl`Twoja lista życzeń w grze jest pusta.`,
  /** Under a player's name: his position and OVR. */
  line: (position: string, overall: number): string => `${position} · OVR ${overall}`,
} as const;
