import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { testPlayer } from "../logic/test-support/player-fixtures.ts";
import { CareerFacts } from "./card-career.tsx";
import { FLAG_LABELS } from "./text.ts";

const render = (
  overrides: Parameters<typeof testPlayer>[0],
  showPotential = true,
  today = overrides,
) =>
  renderToStaticMarkup(
    <CareerFacts
      player={testPlayer(overrides)}
      today={testPlayer(today)}
      showPotential={showPotential}
    />,
  );

// Roadmap 36: the experience bar of the user's squad, with the matches to its level-up as a range.
describe("the card's experience bar", () => {
  it("shows the bar out of 1000, the matches to the level-up and the points it gives", () => {
    const html = render({ levelUpXp: 640, levelUpPoints: 3, overall: 70, potential: 80 });
    expect(html).toMatch(/<dd>640.z.1000, awans za 7–24.mecze<\/dd>/u);
    expect(html).toMatch(/awansie<button.*<dd>3<\/dd>/u);
  });

  it("says a full bar levels up after the next match, and a capped OVR gets no points", () => {
    const html = render({ levelUpXp: 1000, levelUpPoints: 0, overall: 80, potential: 80 });
    expect(html).toMatch(/1000.z.1000, awans po najbliższym meczu/u);
    expect(html).toMatch(/<dd>0 \(OVR osiągnął potencjał, więc awans nie doda punktów\)<\/dd>/u);
  });

  // CodeRabbit on #201: the reason names the potential, which stays hidden while the potential does.
  it("leaves the reason out while the potential is hidden", () => {
    const html = render({ levelUpXp: 400, levelUpPoints: 0, overall: 80, potential: 80 }, false);
    expect(html).toMatch(/awansie<button.*<dd>0<\/dd>/u);
    expect(html).not.toContain("potencjał, więc");
  });

  it("gives the level-up by today's OVR while a profile shows him at his potential", () => {
    const today = { levelUpXp: 640, levelUpPoints: 4, overall: 60, potential: 70 };
    const html = render({ ...today, overall: 70 }, true, today);
    expect(html).toMatch(/awansie<button.*<dd>4<\/dd>/u);
    expect(html).not.toContain("potencjał, więc");
  });

  it("names one count of matches when the range closes", () => {
    expect(render({ levelUpXp: 990, levelUpPoints: 0 })).toMatch(/awans za 1.mecz</u);
  });

  it("shows no bar outside the user's squad", () => {
    expect(render({ levelUpXp: null, levelUpPoints: null })).not.toContain("Doświadczenie");
  });
});

// Owner, 2026-11-14: „1. CPS” as the role and „RWB” as the slot in the best eleven on one card.
describe("the card's place in the best eleven", () => {
  it("names the slot as the localized player names it, as the role beside it", () => {
    const html = render({
      role: 1024 + 2,
      roleName: "1. CPS",
      bestEleven: 2,
      bestElevenName: "CPS",
    });
    expect(html).toMatch(/jedenastce.*<dd>CPS<\/dd>/u);
    expect(html).not.toContain("RWB");
  });
});

describe("the card's sale and loan flags", () => {
  it("shows each row only when its verdict exists, the loan after the sale", () => {
    const both = render({ clubWillSell: true, clubWillLoan: false });
    const sale = both.indexOf(FLAG_LABELS.clubWillSell);
    const loan = both.indexOf(FLAG_LABELS.clubWillLoan);
    expect(sale).toBeGreaterThanOrEqual(0);
    expect(loan).toBeGreaterThan(sale);
    expect(both.slice(sale, loan)).toMatch(/<dd[^>]*>tak/u);
    expect(both.slice(loan)).toMatch(/<dd[^>]*>nie/u);

    const none = render({ clubWillSell: null, clubWillLoan: null });
    expect(none).not.toContain(FLAG_LABELS.clubWillSell);
    expect(none).not.toContain(FLAG_LABELS.clubWillLoan);
  });
});
