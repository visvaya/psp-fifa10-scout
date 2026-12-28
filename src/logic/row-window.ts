// Which rows of a long list are drawn: rows of one fixed height, those on screen and a margin around them.

/** Rows drawn beyond the screen on each side, so a quick scroll shows no gap. */
const MARGIN_ROWS = 12;

export const rowWindow = (list: {
  readonly count: number;
  /** The first row at the top of the screen; past the end when the list has just become shorter. */
  readonly first: number;
  /** How many rows the screen holds. */
  readonly visible: number;
}): { readonly start: number; readonly end: number } => {
  const { count, visible } = list;
  const first = Math.max(0, Math.min(list.first, count - visible));
  return {
    start: Math.max(0, first - MARGIN_ROWS),
    end: Math.min(count, first + visible + MARGIN_ROWS),
  };
};
