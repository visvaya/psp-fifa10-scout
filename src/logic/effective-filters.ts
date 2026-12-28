import { withoutCareerFilters } from "./filter-changes.ts";
import { filterPlayers } from "./filter-players.ts";
import type { PlayerFilters } from "./filter-players.ts";
import type { ScoutFilters, ScoutState } from "./scout-state.ts";
import { shownPlayers } from "./signed-list.ts";
import { watchedIds } from "./watchlist.ts";

/** The filters filterPlayers takes. The watchlist's player ids go in only while the list field is set. */
export const effectiveFilters = (
  all: ScoutFilters,
  myTeamId: number | null,
  watchlistIds: ReadonlySet<number>,
): PlayerFilters => {
  // A career filter left without a career would hide every player: it is ignored, not counted.
  const { myClub, ...filters } = myTeamId === null ? withoutCareerFilters(all) : all;
  return {
    ...filters,
    ...(filters.onList === undefined ? {} : { myListIds: watchlistIds }),
    // The club status shows only with a career: fifa.db alone has no free agents.
    clubStatus: myTeamId === null ? "available" : (filters.clubStatus ?? "available"),
    ...(myClub === undefined || myTeamId === null
      ? {}
      : myClub === "hide"
        ? { excludeTeamId: myTeamId }
        : { onlyTeamId: myTeamId }),
  };
};

/** How many players the list shows with the current filters, for the start screen's button. */
export const listedCount = (state: ScoutState): number =>
  filterPlayers(
    shownPlayers(state) ?? [],
    effectiveFilters(state.filters, state.myTeamId, watchedIds(state.watchlist)),
  ).length;
