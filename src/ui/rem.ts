// Sizes read from the stylesheets in rem, for layout measured in the page rather than set in CSS.

/** A size token of the stylesheets in rem; one in em counts as rem, as the cells use the body's font. */
export const tokenRem = (token: string): number =>
  Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue(token)) || 0;

/** The small gap between a mark and what it stands beside (--space-1), in rem. */
export const gapRem = (): number => tokenRem("--space-1");

/** The inline padding of a position plate on both sides (--space-1), in rem. */
export const positionPlateRem = (): number => 2 * tokenRem("--space-1");

/** The root font size in px, which enlarged text raises. */
export const rootFontPx = (): number =>
  Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
