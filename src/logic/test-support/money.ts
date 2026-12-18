// The game's two roundings, read through the amounts the tool shows.
import { moneyIn } from "../transfer-price.ts";

/** An amount rounded as the game shows a price or a market wage. */
export const roundPrice = (amount: number): number =>
  moneyIn({ priceEuro: amount, wageEuro: null, storedWage: false }, 1).price ?? NaN;

/** An amount rounded as the game shows a wage paid or a budget. */
export const roundMoney = (amount: number): number =>
  moneyIn({ priceEuro: null, wageEuro: amount, storedWage: true }, 1).wage ?? NaN;
