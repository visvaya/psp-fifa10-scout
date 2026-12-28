// The filtered players, virtualized with fixed row heights: the sortable desktop table. The phone rows
// (player-rows.tsx) share its columns, values, marks and virtual rows.
import { useVirtualizer } from "@tanstack/react-virtual";
import { memo, useCallback, useEffect, useRef } from "react";
import type { Dispatch, JSX, ReactNode, RefObject, UIEvent } from "react";
import { flagValue, isFlagKey, isRangeKey, rangeValue } from "../logic/filter-players.ts";
import { isAttributeName } from "../logic/attributes.ts";
import type { CurrencyCode } from "../data/career-save.ts";
import type { Player } from "../logic/players.ts";
import type { ScoutAction, ScoutSort } from "../logic/scout-state.ts";
import { ratingValueOf } from "../logic/sort-players.ts";
import type { SortKey } from "../logic/sort-players.ts";
import { AttributeValue, GainValue } from "./attribute-value.tsx";
import { bestElevenText, CHOICE_VALUE_TEXT, isChoiceKey, isRoleColumn } from "./chip-text.ts";
import { columnAlign } from "./column-align.ts";
import { columnImage, GameImage, PortraitSlot } from "./game-image.tsx";
import { Icon } from "./icon.tsx";
import { PositionName } from "./position-name.tsx";
import { rootFontPx } from "./rem.ts";
import { FLAG_LABELS, formatNumber, formatRating, RANGE_LABELS, TEXT } from "./text.ts";
import { ATTRIBUTE_LABELS } from "./text-attributes.ts";
import { COLUMN_TEXT } from "./text-columns.ts";
import { useTableWidths } from "./player-list-widths.ts";
import { ColumnGroup, Spacer } from "./table-parts.tsx";

/** Row heights as list.css sets them (td 3rem, .player-row 3.625rem). */
export const ROW_HEIGHT_REM = { table: 3, list: 3.625 } as const;

type TextColumn = keyof typeof TEXT.columns;

const isTextColumn = (key: string): key is TextColumn => key in TEXT.columns;

const isRangeField = (key: string): key is keyof typeof RANGE_LABELS => key in RANGE_LABELS;

/**
 * ratingName: the name of the position rating filter's position, in the game language; currency: the
 * career's, named in the price and wage headings.
 */
export const columnLabel = (
  key: SortKey,
  ratingName: string | null = null,
  currency: CurrencyCode | null = null,
): string => {
  if (currency !== null) return TEXT.withCurrency(key, columnLabel(key, ratingName), currency);
  if (key === "positionRating") {
    return ratingName === null ? TEXT.columns.overall : TEXT.ratingAt(ratingName);
  }
  if (key === "ratingGain") return ratingName === null ? TEXT.ratingGain : TEXT.gainAt(ratingName);
  if (key === "positionPeak")
    return ratingName === null ? RANGE_LABELS.peak : TEXT.peakAt(ratingName);
  if (isAttributeName(key)) return ATTRIBUTE_LABELS[key];
  if (isFlagKey(key)) return FLAG_LABELS[key];
  if (isTextColumn(key)) return TEXT.columns[key];
  return isRangeField(key) ? RANGE_LABELS[key] : key;
};

export interface ListProps {
  readonly players: readonly Player[];
  /** Every player of the game: the table's column widths fit them all, whatever the filters. */
  readonly allPlayers: readonly Player[];
  readonly sort: ScoutSort;
  /** The columns to show, the name first in the table (effectiveColumns). */
  readonly columns: readonly SortKey[];
  /** The position of the position rating filter, shown as a column; null without that filter. */
  readonly ratingCode: number | null;
  /** That position's name in the game language; null without that filter. */
  readonly ratingName: string | null;
  /** The currency money shows in, null without a career. */
  readonly currency: CurrencyCode | null;
  /** The ids on the own list, whose players get its star. */
  readonly watchedIds: ReadonlySet<number>;
  /** The player whose card is open, marked as the open row. */
  readonly openPlayerId: number | null;
  /** On a phone: the columns pinned beside the name, oldest first. */
  readonly pinnedColumns?: readonly SortKey[];
  /** Where the list's vertical scroll starts, restored from an earlier visit to the view. */
  readonly initialOffset: number;
  /** Remembers the list's vertical scroll as it moves. */
  readonly onScrollOffset: (offset: number) => void;
  readonly dispatch: Dispatch<ScoutAction>;
}

const OVERSCAN_ROWS = 12;

export const useRows = (count: number, rowHeightRem: number, initialOffset: number) => {
  const scrollRef = useRef<HTMLElement>(null);
  const rowHeight = rowHeightRem * rootFontPx();
  // oxlint-disable-next-line react/incompatible-library -- no React Compiler in this build
  const virtualizer = useVirtualizer({
    count,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowHeight,
    overscan: OVERSCAN_ROWS,
    initialOffset,
  });
  // The virtualizer keeps its sizes; a new root font size (larger text) must lay the rows out again.
  useEffect(() => {
    virtualizer.measure();
  }, [virtualizer, rowHeight]);
  const items = virtualizer.getVirtualItems();
  const before = items[0]?.start ?? 0;
  const after = virtualizer.getTotalSize() - (items.at(-1)?.end ?? 0);
  return { scrollRef, items, before, after };
};

/** The results' heading: it takes the focus a closed card cannot give back to a player no longer listed. */
export const RESULTS_TITLE_ID = "results-title";

/** Whether the player is on the game's shortlist and on the own list. */
export interface ListMarks {
  readonly player: Player;
  readonly watched: boolean;
}

/** The marks in words, in the order they always had: the game's shortlist, then the own list. */
const marksWords = ({ player, watched }: ListMarks): readonly string[] =>
  [player.shortlisted ? TEXT.shortlisted : "", watched ? TEXT.watched : ""].filter(
    (word) => word !== "",
  );

/**
 * The marks before the face, one above the other: the own list's star in the accent colour and the
 * game's shortlist as a game pad in its colour; each named and with a tooltip.
 */
export const RowMarks = ({ player, watched }: ListMarks) => (
  <span className="marks">
    {watched ? <Icon name="star" size={16} className="mark star" label={TEXT.watched} /> : null}
    {player.shortlisted ? (
      <Icon name="game" size={16} className="mark wish" label={TEXT.shortlisted} />
    ) : null}
  </span>
);

/** A player's name with his marks' words, as the row button is named for screen readers. */
const rowName = ({ player, watched }: ListMarks): string => {
  const words = marksWords({ player, watched });
  return words.length === 0 ? player.name : `${player.name} ${words.join(", ")}`;
};

/**
 * The club name, or what stands in for it: a junior of the user's academy, a scouted junior not signed
 * yet (the game: no contract), or a free agent.
 */
export const clubText = (player: Player): string =>
  player.clubName ??
  (player.academy
    ? TEXT.youth
    : player.youth && !player.freeAgent
      ? TEXT.noContract
      : TEXT.freeAgent);

const cellText = (player: Player, key: TextColumn): string | number | null => {
  if (key === "positionCode") return player.positionName;
  if (key === "clubName") return clubText(player);
  if (key === "price") return player.price === null ? null : formatNumber(player.price);
  if (isRoleColumn(key)) return player[`${key}Name`];
  if (key === "bestEleven") return bestElevenText(player);
  const value = player[key];
  // A list value can be missing (no state outside the club): the dash, not its name.
  return isChoiceKey(key) && value !== null ? CHOICE_VALUE_TEXT[key](value) : value;
};

/** A cell without a value: a dash, named for screen readers. */
export const MissingValue = () => (
  <span className="missing-value">
    <span aria-hidden="true">{TEXT.missingMark}</span>
    <span className="visually-hidden">{TEXT.missingValue}</span>
  </span>
);

/** The rating a column shows with its colour band, or null for a text column. */
const ratingIn = (player: Player, column: SortKey, ratingCode: number | null): number | null => {
  if (column === "overall") return player.overall;
  if (column === "potential") return player.potential;
  if (column === "peak") return player.peak;
  if (column === "bestPeak") return player.bestPeak;
  if (column === "positionRating" || column === "positionPeak")
    return ratingValueOf(player, column, ratingCode);
  return isAttributeName(column) ? player.attributes[column] : null;
};

/** A column's number: a rating, or the gain of the chosen position over the OVR. */
const numberIn = (player: Player, column: SortKey, ratingCode: number | null): number | null =>
  column === "ratingGain"
    ? ratingValueOf(player, column, ratingCode)
    : ratingIn(player, column, ratingCode);

/** A column's text when it has no badge, or null when the player has no value for it. */
const valueText = (player: Player, column: SortKey): string | null => {
  if (isFlagKey(column)) {
    const flag = flagValue(player, column);
    return flag === null ? null : TEXT.flagValues[flag ? "yes" : "no"];
  }
  if (isTextColumn(column)) {
    const text = cellText(player, column);
    return text === null ? null : String(text);
  }
  const field = isRangeKey(column) || column === "bestPeakGain" ? rangeValue(player, column) : null;
  if (field === null) return null;
  return column === "form" ? formatRating(field) : formatNumber(field);
};

/**
 * A column's text as ColumnValue shows it, the dash of a missing value included, or null for a rating
 * or the gain, drawn as badges.
 */
export const columnText = (
  player: Player,
  column: SortKey,
  ratingCode: number | null,
): string | null =>
  numberIn(player, column, ratingCode) === null
    ? (valueText(player, column) ?? TEXT.missingMark)
    : null;

/** A column's value: a rating with its colour band, the gain with its sign, a number, or the text. */
export const ColumnValue = (props: {
  player: Player;
  column: SortKey;
  ratingCode: number | null;
}) => {
  const { player, column, ratingCode } = props;
  const value = numberIn(player, column, ratingCode);
  if (value !== null) {
    if (column === "ratingGain") return <GainValue value={value} />;
    return column === "bestPeak" && player.bestPeakCode !== null && player.bestPeakName !== null ? (
      <span className="best-peak">
        <AttributeValue value={value} />{" "}
        <PositionName code={player.bestPeakCode} name={player.bestPeakName} />
      </span>
    ) : (
      <AttributeValue value={value} />
    );
  }
  // The position in the colour of its line.
  if (column === "positionCode")
    return <PositionName code={player.positionCode} name={player.positionName} />;
  const text = valueText(player, column);
  if (text === null) return <MissingValue />;
  const image = columnImage(column, player);
  return image === null ? (
    text
  ) : (
    <>
      <GameImage image={image} />
      {text}
    </>
  );
};

/** The triangles of a sortable head: up for ascending, down for descending, faint until used. */
const SortTriangles = () => (
  <svg className="sort" viewBox="36 -36 184 328" aria-hidden="true" focusable="false">
    <path
      className="up"
      transform="translate(0 -82)"
      d="M215.39,163.06A8,8,0,0,1,208,168H48a8,8,0,0,1-5.66-13.66l80-80a8,8,0,0,1,11.32,0l80,80A8,8,0,0,1,215.39,163.06Z"
    />
    <path
      className="down"
      transform="translate(0 82)"
      d="M213.66,101.66l-80,80a8,8,0,0,1-11.32,0l-80-80A8,8,0,0,1,48,88H208a8,8,0,0,1,5.66,13.66Z"
    />
  </svg>
);

/** A heading's alignment class: short numbers in the middle, money at the right. */
export const alignClass = (column: SortKey): string =>
  columnAlign(column) === "center" ? "m" : columnAlign(column) === "right" ? "n" : "";

const HeaderCell = ({
  column,
  label,
  sort,
  dispatch,
}: { column: SortKey; label: string } & Pick<ListProps, "sort" | "dispatch">) => {
  const sorted = sort.key === column;
  return (
    <th
      scope="col"
      aria-sort={sorted ? sort.direction : undefined}
      className={alignClass(column) || undefined}
    >
      <button
        type="button"
        className="sort-button"
        aria-label={sorted ? TEXT.sortedBy(label, sort.direction) : label}
        onClick={() => {
          dispatch({ type: "sort-changed", key: column });
        }}
      >
        <span className="sort-label">{label}</span>
        <SortTriangles />
      </button>
    </th>
  );
};

/** Memoed so opening or closing the card re-renders only the rows whose open mark changed. */
const TableRow = memo(function TableRow({
  player,
  watched,
  index,
  columns,
  ratingCode,
  open,
  dispatch,
}: ListMarks & {
  index: number;
  columns: readonly SortKey[];
  ratingCode: number | null;
  open: boolean;
  dispatch: Dispatch<ScoutAction>;
}) {
  return (
    <tr aria-rowindex={index + 2} className={open ? "row-open" : undefined}>
      <th scope="row">
        <button
          type="button"
          className="sort-button who"
          data-player-id={player.id}
          aria-label={rowName({ player, watched })}
          onClick={() => {
            dispatch({ type: "player-opened", id: player.id });
          }}
        >
          <PortraitSlot player={player} />
          <span className="who-name">{player.name}</span>
          <RowMarks player={player} watched={watched} />
        </button>
      </th>
      {columns.slice(1).map((column) => (
        <td
          key={column}
          className={
            ["num", alignClass(column)].filter((name) => name !== "").join(" ") || undefined
          }
        >
          <ColumnValue player={player} column={column} ratingCode={ratingCode} />
        </td>
      ))}
    </tr>
  );
});

/** A cell's text for its width, null for a rating cell. */
const widthText = (player: Player, column: SortKey): string | null =>
  columnText(player, column, null);

const TableHeader = memo(function TableHeader(props: {
  readonly columns: readonly SortKey[];
  readonly label: (column: SortKey) => string;
  readonly sort: ScoutSort;
  readonly dispatch: Dispatch<ScoutAction>;
}): JSX.Element {
  return (
    <thead>
      <tr aria-rowindex={1}>
        {props.columns.map((column) => (
          <HeaderCell
            key={column}
            column={column}
            label={props.label(column)}
            sort={props.sort}
            dispatch={props.dispatch}
          />
        ))}
      </tr>
    </thead>
  );
});

/** The drawn rows between the spacers that hold the virtual list's scroll height. */
const TableBody = (props: {
  readonly rows: ReturnType<typeof useRows>;
  readonly players: readonly Player[];
  readonly columns: readonly SortKey[];
  readonly ratingCode: number | null;
  readonly watchedIds: ReadonlySet<number>;
  readonly openPlayerId: number | null;
  readonly dispatch: Dispatch<ScoutAction>;
}): JSX.Element => {
  const { rows, players, columns, ratingCode, watchedIds, openPlayerId, dispatch } = props;
  return (
    <tbody>
      <Spacer height={rows.before} columns={columns.length} />
      {rows.items.map((item) => {
        const player = players[item.index];
        return player === undefined ? null : (
          <TableRow
            key={player.id}
            player={player}
            watched={watchedIds.has(player.id)}
            index={item.index}
            columns={columns}
            ratingCode={ratingCode}
            open={openPlayerId === player.id}
            dispatch={dispatch}
          />
        );
      })}
      <Spacer height={rows.after} columns={columns.length} />
    </tbody>
  );
};

/** The table's scrolling area: a named region, focusable so its sideways columns are in a keyboard's reach. */
export const ListScroller = (props: {
  readonly scrollRef: RefObject<HTMLElement | null>;
  readonly className: string;
  readonly onScroll: (event: UIEvent<HTMLElement>) => void;
  readonly children: ReactNode;
}): JSX.Element => (
  <section
    ref={props.scrollRef}
    className={props.className}
    aria-label={COLUMN_TEXT.playerTableRegion}
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the table scrolls sideways; focusable, its far columns are in a keyboard's reach (axe scrollable-region-focusable)
    tabIndex={0}
    onScroll={props.onScroll}
  >
    {props.children}
  </section>
);

export const PlayerTable = (props: ListProps): JSX.Element => {
  const { players, allPlayers, sort, columns, ratingCode, ratingName, currency, dispatch } = props;
  const rows = useRows(players.length, ROW_HEIGHT_REM.table, props.initialOffset);
  const label = useCallback(
    (column: SortKey) => columnLabel(column, ratingName, currency),
    [ratingName, currency],
  );
  const tableRef = useRef<HTMLTableElement>(null);
  const { widths, style } = useTableWidths({
    table: tableRef,
    drawn: rows.items.length > 0,
    rows: allPlayers,
    columns,
    label,
    text: widthText,
  });
  return (
    <ListScroller
      scrollRef={rows.scrollRef}
      className="scroll table-scroll"
      onScroll={(event) => {
        props.onScrollOffset(event.currentTarget.scrollTop);
      }}
    >
      <table
        ref={tableRef}
        className={widths === null ? "players" : "players measured"}
        style={style}
        aria-rowcount={players.length + 1}
      >
        <ColumnGroup widths={widths} columns={columns} />
        <TableHeader columns={columns} label={label} sort={sort} dispatch={dispatch} />
        <TableBody
          rows={rows}
          players={players}
          columns={columns}
          ratingCode={ratingCode}
          watchedIds={props.watchedIds}
          openPlayerId={props.openPlayerId}
          dispatch={dispatch}
        />
      </table>
    </ListScroller>
  );
};
