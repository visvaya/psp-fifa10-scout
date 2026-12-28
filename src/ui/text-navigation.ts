// The navigation's texts: the landmark's name and the view names, reusing the titles of their modules.
import { CLUB_TEXT } from "./text-club.ts";
import { NOTES_TEXT } from "./text-notes.ts";
import { TEXT } from "./text.ts";
import { WATCHLIST_TEXT } from "./text-watchlist.ts";

export const NAV_TEXT = {
  label: "Główna",
  skipToPlayers: "Przejdź do listy",
  players: "Zawodnicy",
  notes: NOTES_TEXT.title,
  watchlist: WATCHLIST_TEXT.viewTitle,
  club: CLUB_TEXT.title,
  files: TEXT.showFiles,
} as const;
