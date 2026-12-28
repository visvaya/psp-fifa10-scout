// The filtered players on phones: the table's rows scrolling sideways under a pinned first column with
// the marks, the face, the name and the line under it.
import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, Dispatch, JSX, ReactNode, RefObject, UIEvent } from "react";
import { fitPins } from "../logic/column-pins.ts";
import type { Player } from "../logic/players.ts";
import type { ScoutAction } from "../logic/scout-state.ts";
import type { SortKey } from "../logic/sort-players.ts";
import {
  clubText,
  ColumnValue,
  columnLabel,
  columnText,
  ListScroller,
  ROW_HEIGHT_REM,
  RowMarks,
} from "./player-list.tsx";
import type { ListMarks, ListProps } from "./player-list.tsx";
import { fitRows } from "./fit-rows.ts";
import { crestOf, GameImage, PortraitSlot } from "./game-image.tsx";
import { PositionName } from "./position-name.tsx";
import { useBestPeakRoom, useImageRoom, widestTextRem } from "./player-list-widths.ts";
import { pinnedClass, RowsHeader } from "./phone-header.tsx";
import { positionPlateRem, rootFontPx } from "./rem.ts";
import { TEXT } from "./text.ts";
import { useRows } from "./use-rows.ts";
import { NBSP } from "./typeset.ts";

declare module "react" {
  // CSS custom properties in the style type: the phone layout passes its computed widths to list.css.
  interface CSSProperties {
    [property: `--${string}`]: string | undefined;
  }
}

const NO_PINS: readonly SortKey[] = [];

/**
 * The phone table in rem: the pinned first column (at most 236 px; narrowed to 60 % of a narrow list),
 * a rating's width, a label's width per character and the padding of a label or a value.
 */
const PHONE = {
  nameRem: 14.75,
  nameShare: 0.6,
  ratingRem: 2.625,
  paddingRem: 0.5,
  /** The fade at the right edge while columns follow (--space-5 in base.css). */
  fadeRem: 1.25,
} as const;

/**
 * The width of a phone number column in rem: a rating's, its label's whole (owner, 2026-11-05: labels are
 * not cut) or its widest value's.
 */
const phoneColumnRem = (labelRem: number, valueRem: number): number =>
  Math.max(PHONE.ratingRem, labelRem + PHONE.paddingRem, valueRem + PHONE.paddingRem);

/** Each label's width in rem, in the labels' font (bold, --font-size-sm). */
const measureLabels = (labels: readonly string[]): readonly number[] => {
  const root = getComputedStyle(document.documentElement);
  const sizeRem = Number.parseFloat(root.getPropertyValue("--font-size-sm")) || 1;
  const font = `600 ${String(sizeRem * rootFontPx())}px ${getComputedStyle(document.body).fontFamily}`;
  return labels.map((label) => widestTextRem([label], font));
};

/**
 * Each column's widest text in rem over every player, so the widths stay put whatever the filters; the
 * best peak's badge with its widest position, a name with the game's image before it.
 */
const useValueRems = (
  players: readonly Player[],
  columns: readonly SortKey[],
  ratingCode: number | null,
  besideRem: number,
): readonly number[] => {
  const imageRoom = useImageRoom();
  return useMemo(() => {
    const body = getComputedStyle(document.body);
    const positionFont = `700 ${body.fontSize} ${body.fontFamily}`;
    const platePad = positionPlateRem();
    return columns.map((column) => {
      if (column === "bestPeak" && besideRem > 0) return PHONE.ratingRem + besideRem;
      const texts = players.flatMap((player) => columnText(player, column, ratingCode) ?? []);
      const valueRem =
        column === "positionCode"
          ? widestTextRem(texts, positionFont) + platePad
          : widestTextRem(texts);
      return imageRoom(column) + valueRem;
    });
  }, [players, columns, ratingCode, besideRem, imageRoom]);
};

/** The widths of the phone table's columns in rem, the pinned first column's from list.css. */
const phoneLayout = (widths: readonly number[]): CSSProperties => {
  const sum = widths.reduce((total, width) => total + width, 0);
  return {
    "--phone-name": `min(${String(PHONE.nameRem)}rem, ${String(PHONE.nameShare * 100)}cqw)`,
    // The name takes the room few columns leave.
    "--phone-columns": `minmax(var(--phone-name), 1fr) ${widths.map((width) => `${String(width)}rem`).join(" ")}`,
    // At least the screen; wider when the columns do not fit, so the table scrolls sideways.
    "--phone-width": `max(100%, calc(var(--phone-name) + ${String(sum)}rem + var(--space-4)))`,
  };
};

/**
 * The club after its separator, in parts the ellipsis replaces whole: the separator with the image and
 * the first word, then each further word after a non-breaking space, so the line never ends in a space
 * before the ellipsis.
 */
const WholeWords = ({
  text,
  separator,
  image,
}: {
  text: string;
  separator: string;
  image: ReactNode;
}) => {
  const [first = ""] = text.split(" ");
  return (
    <>
      <span className="meta-part">
        {separator}
        {image}
        {first}
      </span>
      {/* Keyed by where each word starts: words may repeat ("Landu Landu"). */}
      {[...text.matchAll(/ (\S+)/gu)].map((match) => (
        <span key={match.index} className="meta-part">
          {NBSP}
          {match[1]}
        </span>
      ))}
    </>
  );
};

/**
 * The name, also as "A. Surname" when it has two parts, which list.css shows instead once the full name
 * no longer fits its column (fitNames measures each row, so no length decides it in advance).
 */
const PhoneName = ({ player }: { player: Player }) =>
  player.initialName !== null ? (
    <span className="player-row-name has-initial">
      <span className="player-row-name-full">{player.name}</span>
      <span className="player-row-name-short" aria-hidden="true">
        {player.initialName}
      </span>
    </span>
  ) : (
    <span className="player-row-name">{player.name}</span>
  );

/**
 * Where the list scrolls so a focused label shows whole between the pinned heads and the right edge's
 * fade (from its start when it does not fit there). Measured within the header's content, whatever the
 * header's own scroll. A pinned head stays where it is.
 */
const scrollShowing = (label: HTMLElement, header: HTMLElement, from: number): number => {
  if (label.classList.contains("pinned")) return from;
  const box = label.getBoundingClientRect();
  const headerBox = header.getBoundingClientRect();
  const origin = headerBox.left - header.scrollLeft;
  const rem = rootFontPx();
  const [left, right] = [box.left - origin, box.right - origin];
  // The pinned heads keep their place; the last one's right edge is where the scrolling columns start.
  const head =
    [...header.querySelectorAll(".player-rows-grid > .pinned")].at(-1) ??
    header.querySelector(".player-rows-grid > :first-child");
  const covered = head ? head.getBoundingClientRect().right - headerBox.left : 0;
  const edge = header.clientWidth - PHONE.fadeRem * rem;
  const fits = (scroll: number) => left - scroll >= covered && right - scroll <= edge;
  if (fits(from)) return from;
  const showEnd = right - edge;
  if (showEnd > from && fits(showEnd)) return showEnd;
  // A label wider than the room beside the pinned heads shows from its start, a padding right of them.
  return left - PHONE.paddingRem * rem - covered;
};

/**
 * Tells list.css, on the frame of the list and its labels, how far the list has scrolled sideways,
 * whether columns lie beyond its right edge and how wide its scrollbar is.
 */
const followScroll = (list: HTMLElement, frame: HTMLElement): void => {
  const { clientWidth, offsetWidth } = list;
  // From where the labels end rather than from the scroll width: Chromium can stop short of the scroll
  // width by the scrollbar's width. A pixel's leeway for rounding.
  const edge = list.getBoundingClientRect().left + clientWidth;
  const cut = [...frame.querySelectorAll(".player-rows-grid > .column-label")]
    .map((label) => label.getBoundingClientRect())
    .find((box) => box.right > edge + 1);
  frame.style.setProperty("--phone-scrollbar", `${String(offsetWidth - clientWidth)}px`);
  frame.toggleAttribute("data-more", cut !== undefined);
  fitRows(frame);
};

/**
 * The line under the name (position, age, club, owner, 2026-11-05): the line's ellipsis replaces the age,
 * and the club's words, whole, never leaving a space before it. What has a column shows there instead.
 */
const MetaLine = ({ player, columns }: { player: Player; columns: readonly SortKey[] }) => {
  const [position, age, club] = [
    !columns.includes("positionCode"),
    !columns.includes("age"),
    !columns.includes("clubName"),
  ];
  if (!(position || age || club)) return null;
  // The first part opens the line and needs no separator.
  return (
    <span className="player-row-meta">
      {position ? <PositionName code={player.positionCode} name={player.positionName} /> : null}
      {age ? (
        <span className="meta-part">
          {position ? TEXT.rowMetaPartSeparator : ""}
          {TEXT.years(player.age)}
        </span>
      ) : null}
      {club ? (
        <WholeWords
          text={clubText(player)}
          separator={position || age ? TEXT.rowMetaPartSeparator : ""}
          image={<GameImage image={crestOf(player.clubId)} />}
        />
      ) : null}
    </span>
  );
};

/**
 * One phone row: the pinned first column (marks, face, name and the line under it), then the columns.
 * @internal Tested alone: the list around it measures the page.
 */
export const PhoneRow = memo(function PhoneRow(
  props: ListMarks & {
    columns: readonly SortKey[];
    labels: readonly string[];
    ratingCode: number | null;
    /** "Zawsze pokazuj portrety" (roadmap 117): the portrait also beside further columns. */
    alwaysPortrait: boolean;
    /** The left edge of each pinned column, beside the pinned name column. */
    pinLeft?: ReadonlyMap<SortKey, string>;
    dispatch: Dispatch<ScoutAction>;
  },
) {
  const { player, watched, columns, labels, ratingCode, alwaysPortrait, dispatch } = props;
  return (
    <button
      type="button"
      className="player-row"
      data-player-id={player.id}
      onClick={() => {
        dispatch({ type: "player-opened", id: player.id });
      }}
    >
      <span className="player-row-text">
        {/* Portraits by default only on the basic list, the name and the rating column: with any
            further column the name needs the room (owner, 2026-11-13), unless the user asks for
            them always (owner, 2026-11-14). */}
        {alwaysPortrait || columns.every((column) => column === "overall") ? (
          <PortraitSlot player={player} />
        ) : null}
        <span className="player-row-name-col">
          <PhoneName player={player} />
          <MetaLine player={player} columns={columns} />
        </span>
        <RowMarks player={player} watched={watched} />
      </span>
      {columns.map((column, index) => {
        const left = props.pinLeft?.get(column);
        return (
          <span
            key={column}
            className={pinnedClass("player-row-cell", column, left)}
            style={left === undefined ? undefined : { left }}
          >
            <span className="visually-hidden">{labels[index]}</span>
            <ColumnValue player={player} column={column} ratingCode={ratingCode} />
          </span>
        );
      })}
    </button>
  );
});

/**
 * The frame and the rows for followScroll, which also runs as the screen, the text size and the columns
 * change, as they move the edges as much as scrolling does.
 */
const useFollowedEdges = (scrollRef: RefObject<HTMLElement | null>) => {
  const frameRef = useRef<HTMLDivElement>(null);
  const rowsRef = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => {
    const [frame, list, rows] = [frameRef.current, scrollRef.current, rowsRef.current];
    if (frame === null || list === null || rows === null) return undefined;
    const observer = new ResizeObserver(() => {
      followScroll(list, frame);
    });
    observer.observe(list);
    observer.observe(rows);
    return () => {
      observer.disconnect();
    };
  }, [scrollRef]);
  return { frameRef, rowsRef };
};

/** The list's width in px while columns are pinned: the room the pins have beside the name. */
const useListWidth = (ref: RefObject<HTMLElement | null>, active: boolean): number => {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const list = ref.current;
    if (!active || list === null) return undefined;
    const update = () => {
      setWidth(list.clientWidth);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(list);
    return () => {
      observer.disconnect();
    };
  }, [ref, active]);
  return active ? width : 0;
};

/** The columns' labels and the grid that fits them, the pinned ones first after the name. */
const usePhoneColumns = (props: ListProps, listWidth: number) => {
  const { allPlayers, columns, ratingCode, ratingName, currency, pinnedColumns } = props;
  const room = useBestPeakRoom(allPlayers);
  const valueRems = useValueRems(allPlayers, columns, ratingCode, room.besideRem);
  // Measured once per change of the columns or their values, not on every render.
  return useMemo(() => {
    // The potential's short label, as the narrow rows have always shown it.
    const labels = columns.map((column) =>
      column === "potential" ? TEXT.potentialShort : columnLabel(column, ratingName, currency),
    );
    const widths = measureLabels(labels).map((labelRem, index) =>
      phoneColumnRem(labelRem, valueRems[index] ?? 0),
    );
    const rem = rootFontPx();
    const at = new Map(columns.map((column, index) => [column, index]));
    const widthOf = (key: SortKey) => (widths[at.get(key) ?? -1] ?? 0) * rem;
    const shown = (pinnedColumns ?? NO_PINS).filter((key) => at.has(key));
    const pins = fitPins(shown, {
      name: Math.min(PHONE.nameRem * rem, PHONE.nameShare * listWidth),
      width: listWidth,
      column: widthOf,
    });
    const ordered = [...pins, ...columns.filter((key) => !pins.includes(key))];
    const orderedLabels = ordered.map((key) => labels[at.get(key) ?? 0] ?? "");
    const orderedWidths = ordered.map((key) => widths[at.get(key) ?? 0] ?? 0);
    const pinLeft = new Map<SortKey, string>();
    pins.forEach((key, index) => {
      const before = orderedWidths.slice(0, index).reduce((total, width) => total + width, 0);
      pinLeft.set(key, `calc(var(--phone-name) + ${String(before)}rem)`);
    });
    return {
      columns: ordered,
      labels: orderedLabels,
      layout: { ...phoneLayout(orderedWidths), ...room.style },
      pinLeft,
    };
  }, [columns, ratingName, currency, valueRems, room.style, pinnedColumns, listWidth]);
};

/**
 * Scrolls the list to a focused label. The list owns the sideways scroll and the labels follow it, so
 * the two never drift apart, whichever browser also scrolls the labels to the focus by itself.
 */
const showFocusedLabel = (
  label: HTMLElement,
  list: HTMLElement | null,
  header: HTMLElement | null,
) => {
  if (list === null || header === null) return;
  list.scrollTo({ left: scrollShowing(label, header, list.scrollLeft), behavior: "instant" });
  header.scrollTo({ left: list.scrollLeft, behavior: "instant" });
};

const useFittedRows = (frameRef: RefObject<HTMLDivElement | null>): void => {
  // Rows come and go as the list scrolls down: each new one fits its name too.
  useLayoutEffect(() => {
    if (frameRef.current !== null) fitRows(frameRef.current);
  });
};

/** The phone list's refs, rows and columns, with its labels' focus scrolling the list to them. */
const usePhoneView = (props: ListProps) => {
  const headerRef = useRef<HTMLDivElement>(null);
  const { scrollRef, items, before, after } = useRows(
    props.players.length,
    ROW_HEIGHT_REM.list,
    props.initialOffset,
  );
  const listWidth = useListWidth(scrollRef, (props.pinnedColumns ?? NO_PINS).length > 0);
  const { columns, labels, layout, pinLeft } = usePhoneColumns(props, listWidth);
  const { frameRef, rowsRef } = useFollowedEdges(scrollRef);
  useFittedRows(frameRef);
  const focusLabel = useCallback(
    (label: HTMLElement) => {
      showFocusedLabel(label, scrollRef.current, headerRef.current);
    },
    [scrollRef, headerRef],
  );
  const onScroll = (event: UIEvent<HTMLElement>) => {
    followListScroll(
      event.currentTarget,
      headerRef.current,
      frameRef.current,
      props.onScrollOffset,
    );
  };
  return {
    headerRef,
    phoneRows: { scrollRef, items, before, after },
    phoneCols: { columns, labels, layout, pinLeft },
    frameRef,
    rowsRef,
    focusLabel,
    onScroll,
  };
};

/** Follows the list's sideways scroll with the labels and the edge marks. */
const followListScroll = (
  list: HTMLElement,
  header: HTMLElement | null,
  frame: HTMLElement | null,
  onScrollOffset: (offset: number) => void,
): void => {
  if (header !== null) header.scrollTo({ left: list.scrollLeft, behavior: "instant" });
  if (frame !== null) followScroll(list, frame);
  onScrollOffset(list.scrollTop);
};

export const PlayerCards = (
  /** alwaysPortraits: "Zawsze pokazuj portrety", portraits beside further columns too. */
  props: ListProps & { readonly alwaysPortraits: boolean },
): JSX.Element => {
  const { players, ratingCode, sort, watchedIds, alwaysPortraits, dispatch } = props;
  const { headerRef, phoneRows, phoneCols, frameRef, rowsRef, focusLabel, onScroll } =
    usePhoneView(props);
  const { scrollRef, items, before, after } = phoneRows;
  const { columns, labels, layout, pinLeft } = phoneCols;
  return (
    <div ref={frameRef} className="phone-list">
      <RowsHeader
        ref={headerRef}
        columns={columns}
        labels={labels}
        layout={layout}
        pinLeft={pinLeft}
        sort={sort}
        dispatch={dispatch}
        onLabelFocus={focusLabel}
      />
      <ListScroller scrollRef={scrollRef} className="scroll phone-scroll" onScroll={onScroll}>
        <ol
          ref={rowsRef}
          className="player-rows"
          style={{ ...layout, paddingTop: before, paddingBottom: after }}
        >
          {items.map((index) => {
            const player = players[index];
            if (player === undefined) return null;
            return (
              <li key={player.id} aria-setsize={players.length} aria-posinset={index + 1}>
                <PhoneRow
                  player={player}
                  watched={watchedIds.has(player.id)}
                  columns={columns}
                  labels={labels}
                  ratingCode={ratingCode}
                  alwaysPortrait={alwaysPortraits}
                  pinLeft={pinLeft}
                  dispatch={dispatch}
                />
              </li>
            );
          })}
        </ol>
      </ListScroller>
    </div>
  );
};
