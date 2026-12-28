import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { testPlayer } from "../logic/test-support/player-fixtures.ts";
import { NotesView } from "./notes-view.tsx";

const dispatch = () => undefined;
const PLAYER = testPlayer({ id: 1, name: "Jan Piłkarz" });
const NOTE = {
  playerId: 1,
  text: "Pierwsza linia\nDruga linia",
  name: "Jan Piłkarz",
  changedAt: "2026-11-01T10:00:00.000Z",
};

const render = (
  notes: readonly (typeof NOTE)[],
  players = [PLAYER],
  openPlayerId: number | null = null,
) =>
  renderToStaticMarkup(
    <NotesView notes={notes} players={players} dispatch={dispatch} openPlayerId={openPlayerId} />,
  );

describe("the notes view", () => {
  it("shows the face, name, first line and date of a note, marking the open player", () => {
    const html = render([NOTE], [PLAYER], 1);
    expect(html).toContain('class="item item-open"');
    expect(html).toContain('class="face"');
    expect(html).toContain('class="who" data-player-id="1"');
    expect(html).toContain("Pierwsza linia");
    expect(html).not.toContain("Druga linia");
    expect(html).toContain("<time");
  });

  it("keeps a missing player's stored name and asks before removing his note", () => {
    const note = { ...NOTE, playerId: 9, name: "Jan Nowak" };
    const html = render([note], []);
    expect(html).toContain('<strong class="who">Jan Nowak</strong>');
    expect(html).toContain('aria-label="Usuń notatkę: Jan Nowak"');
    expect(html).not.toContain("data-player-id");
  });

  it("says how to make the first note in a message box", () => {
    const html = render([]);
    expect(html).toContain('class="msg"');
    expect(html).toContain("<svg");
    expect(html).toContain("Notatkę dodasz na karcie zawodnika");
  });
});
