import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { testPlayer } from "../logic/test-support/player-fixtures.ts";
import { PlayerCard } from "./player-card.tsx";
import { LEVEL_UP_TEXT } from "./text-level-up.ts";

it("the card gives the level-up of today's player while a profile shows him at his peak", () => {
  const today = testPlayer({ overall: 60, potential: 70, levelUpXp: 640, levelUpPoints: 4 });
  const cardOf = (offerPlayer: typeof today) =>
    renderToStaticMarkup(
      <PlayerCard
        player={{ ...today, overall: 70 }}
        offerPlayer={offerPlayer}
        profile={{ afterSigning: false, atPeak: true }}
        showPotential
        career
        currency={0}
        offer={null}
        curves={new Map()}
        names={{ short: String, abbreviation: String, full: String }}
        watched={false}
        note={undefined}
        dispatch={() => undefined}
        onClose={() => undefined}
      />,
    );
  expect(cardOf(today)).not.toContain(LEVEL_UP_TEXT.capped);
  // Had he stood at his potential today, the card would say so.
  expect(cardOf({ ...today, overall: 70 })).toContain(LEVEL_UP_TEXT.capped);
});
