// The list's width measurements: texts and images in rem, and the wide table's column widths.
import { useMemo } from "react";
import type { CSSProperties } from "react";
import type { Player } from "../logic/players.ts";
import type { SortKey } from "../logic/sort-players.ts";
import { columnImageWidth, useHasGameImages } from "./game-image.tsx";
import { gapRem, positionPlateRem, rootFontPx, tokenRem } from "./rem.ts";
import { TEXT } from "./text.ts";
import { textMeasure } from "./text-width.ts";
import { useColumnWidths } from "./use-column-widths.ts";
import type { WidthSource } from "./use-column-widths.ts";

/** The widest of these texts in rem, in the body's font or the given one. */
export const widestTextRem = (texts: readonly string[], font?: string): number => {
  const style = getComputedStyle(document.body);
  const measure = textMeasure(font ?? `${style.fontSize} ${style.fontFamily}`);
  if (measure === null || texts.length === 0) return 0;
  // Texts that differ only in their digits are equally wide.
  const shapes = new Set(texts.map((text) => text.replaceAll(/\d/gu, "0")));
  return Math.max(...[...shapes].map(measure)) / rootFontPx();
};

/**
 * The room the game's image takes before a column's values, or the portrait's slot before the name, in
 * rem with its gap; 0 without images.
 */
export const useImageRoom = (): ((column: SortKey) => number) => {
  const shown = useHasGameImages();
  return useMemo(() => {
    // Read once: the widths ask for every row and column, and each read restyles the page.
    const [size, portrait] = [tokenRem("--game-image-size"), tokenRem("--portrait-slot-width")];
    const gap = gapRem();
    return (column: SortKey) => {
      const width = column === "name" ? portrait : columnImageWidth(column) * size;
      return shown && width > 0 ? width + gap : 0;
    };
  }, [shown]);
};

/**
 * The best peak cell's two sub-columns (owner, 2026-11-06: in line in every row, not stepped): its badge,
 * then after a --space-1 gap the position plate, as wide as the widest of these players' in its bold font
 * plus the plate's inline padding. The room beside the badge in rem (0 without positions), and that width
 * for list.css (--best-peak-name).
 */
export const useBestPeakRoom = (
  players: readonly Player[],
): { readonly besideRem: number; readonly style: CSSProperties } =>
  useMemo(() => {
    const body = getComputedStyle(document.body);
    const nameRem = widestTextRem(
      players.flatMap((player) => player.bestPeakName ?? []),
      `700 ${body.fontSize} ${body.fontFamily}`,
    );
    const plateRem = nameRem > 0 ? nameRem + positionPlateRem() : 0;
    return {
      besideRem: plateRem > 0 ? gapRem() + plateRem : 0,
      style: { "--best-peak-name": `${String(plateRem)}rem` },
    };
  }, [players]);

/**
 * The room the stars before a name take, in rem: the game shortlist's text star and the own list's
 * outlined star (1em, base.css .star), each with its gap.
 */
const useStarsRoom = () =>
  useMemo(
    () => ({ gameRem: widestTextRem([TEXT.shortlistedMark]) + gapRem(), ownRem: 1 + gapRem() }),
    [],
  );

/**
 * The table's column widths (useColumnWidths): the best peak's with room for its widest position beside
 * the badges, the name's with room for the stars before it; and that position's width for list.css.
 */
export const useTableWidths = (
  source: Omit<WidthSource<Player, SortKey>, "besidePx"> & {
    readonly watchedIds: ReadonlySet<number>;
  },
) => {
  const { watchedIds, ...rest } = source;
  const { besideRem, style } = useBestPeakRoom(rest.rows);
  const { gameRem, ownRem } = useStarsRoom();
  const imageRoom = useImageRoom();
  // The root font size read once, not for every row and column the widths ask about.
  const besidePx = useMemo(() => {
    const rem = rootFontPx();
    const plateRem = positionPlateRem();
    return (column: SortKey, player: Player) =>
      rem *
      (column === "bestPeak"
        ? besideRem
        : column === "name"
          ? (player.shortlisted ? gameRem : 0) +
            (watchedIds.has(player.id) ? ownRem : 0) +
            imageRoom(column)
          : imageRoom(column) + (column === "positionCode" ? plateRem : 0));
  }, [besideRem, gameRem, ownRem, watchedIds, imageRoom]);
  const widths = useColumnWidths({ ...rest, besidePx });
  return { widths, style };
};
