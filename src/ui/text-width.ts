// Text widths in px without drawing the texts: a canvas measures them, corrected for the page's tabular digits.

const SAMPLE_DIGITS = "0".repeat(10);

/** The width of a tabular digit in the font, which a canvas cannot draw. */
const tabularDigitPx = (font: string): number => {
  const sample = document.createElement("span");
  sample.textContent = SAMPLE_DIGITS;
  sample.style.font = font;
  sample.style.fontVariantNumeric = "tabular-nums";
  sample.style.position = "absolute";
  document.body.append(sample);
  const { width } = sample.getBoundingClientRect();
  sample.remove();
  return width / SAMPLE_DIGITS.length;
};

/** Measures texts in a font (the CSS `font` shorthand) as the page draws them; null without a canvas. */
export const textMeasure = (font: string): ((text: string) => number) | null => {
  const context = document.createElement("canvas").getContext("2d");
  if (context === null) return null;
  const digitPx = tabularDigitPx(font);
  return (text) => {
    context.font = font;
    const words = text.replaceAll(/\d/gu, "");
    return context.measureText(words).width + (text.length - words.length) * digitPx;
  };
};
