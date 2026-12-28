import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { testPlayer } from "../logic/test-support/player-fixtures.ts";
import { NOTES_TEXT } from "./text-notes.ts";
import { WATCHLIST_TEXT } from "./text-watchlist.ts";
import { WatchlistView } from "./watchlist-view.tsx";

const dispatch = () => undefined;
const AT = "2026-11-05T10:00:00.000Z";
const PLAYER = testPlayer({
  id: 1,
  name: "Jan Piłkarz",
  positionCode: 29,
  positionName: "RS",
  age: 24,
  overall: 74,
  peak: 80,
  clubName: "Wisła Kraków",
});

const render = (overrides: Partial<Parameters<typeof WatchlistView>[0]> = {}) =>
  renderToStaticMarkup(
    <WatchlistView
      watchlist={[{ playerId: 1, addedAt: AT }]}
      players={[PLAYER]}
      career={false}
      showPotential={false}
      openPlayerId={null}
      dispatch={dispatch}
      {...overrides}
    />,
  );

describe("the wish list view", () => {
  it("shows a player's face, position, age, club and OVR, and no remove button", () => {
    const html = render();
    expect(html).toContain('class="item"');
    expect(html).toContain('class="face"');
    expect(html).toContain("Jan Piłkarz");
    expect(html).toContain('<span class="position position-attack">RS</span>');
    expect(html).toContain("24");
    // The club has a line of its own under the position and age.
    expect(html).toMatch(/24[^<]*<\/span><\/div><div class="item-sub">.*Wisła Kraków/u);
    expect(html).toContain('<span class="rating rating-good">74</span>');
    expect(html).not.toContain("Usuń z twojej listy");
    expect(html).not.toContain("Pokaż listę");
    expect(html).not.toContain("Szczyt");
  });

  it("shows the peak after the OVR with the potential, each under its label, and marks the open player", () => {
    const html = render({ showPotential: true, openPlayerId: 1 });
    expect(html).toContain(">Szczyt</span>");
    expect(html).toContain('<span class="rating rating-high">80</span>');
    expect(html).toContain('class="item item-open"');
  });

  it("shows a peak equal to the OVR too", () => {
    const html = render({ showPotential: true, players: [{ ...PLAYER, peak: PLAYER.overall }] });
    expect(html.match(/<span class="rating rating-good">74<\/span>/gu)).toHaveLength(2);
    expect(html).toContain(">Szczyt</span>");
  });

  it("keeps the stored id of a player the database lacks and still removes him", () => {
    const html = render({ players: [] });
    const name = NOTES_TEXT.unknownPlayer(1);
    expect(html).toContain(name);
    expect(html).toContain(WATCHLIST_TEXT.removeLabel(name));
  });

  it("offers the game's list to choose with a career and says what an empty list needs", () => {
    const html = render({ career: true, watchlist: [] });
    expect(html).toContain('class="seg"');
    expect(html).toContain('<legend class="visually-hidden">Pokaż listę</legend>');
    expect(html).toContain('class="msg"');
    expect(html).toContain("<svg");
    expect(html).toMatch(/Twoja lista w\s+narzędziu jest pusta/u);
  });

  it("says how to fill the game's empty shortlist", () => {
    expect(WATCHLIST_TEXT.emptyGame).toMatch(/Dodaj zawodników do listy w\s+grze/u);
  });
});
