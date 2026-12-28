import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { testPlayer } from "../logic/test-support/player-fixtures.ts";
import { money } from "./card-contract.tsx";
import { Facts } from "./facts.tsx";
import { TEXT } from "./text.ts";

const html = (overrides: Parameters<typeof testPlayer>[0]) =>
  renderToStaticMarkup(<Facts facts={money(testPlayer(overrides), 0)} />);

describe("the card's money rows", () => {
  it("keeps the wage beside a dash for a null price", () => {
    const markup = html({ price: null, wage: 6000, loanedFromId: null });
    expect(markup).toContain(TEXT.card.price);
    expect(markup).toContain(TEXT.card.wage);
    expect(markup).toContain(TEXT.missingMark);
    expect(markup).toContain(TEXT.card.money(6000, 0));
  });

  it("leaves the rows out only when price and wage are both null and he is not on loan", () => {
    expect(money(testPlayer({ price: null, wage: null, loanedFromId: null }), 0)).toEqual([]);
    expect(money(testPlayer({ price: null, wage: null, loanedFromId: 7 }), 0)).toHaveLength(2);
  });
});
