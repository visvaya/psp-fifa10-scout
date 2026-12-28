// The filtered players, virtualized with fixed row heights: a sortable native table on wide
// screens; the phone rows (player-rows.tsx) share its columns, values and virtual rows.
import { useVirtualizer } from "@tanstack/react-virtual";
import { useCallback, useEffect, useRef } from "react";
import type { Dispatch, JSX } from "react";
import { flagValue, isFlagKey, isRangeKey, rangeValue } from "../logic/filter-players.ts";
import { isAttributeName } from "../logic/attributes.ts";
import type { CurrencyCode } from "../data/career-save.ts";
import type { Player } from "../logic/players.ts";
import type { ScoutAction, ScoutSort } from "../logic/scout-state.ts";
import { ratingValueOf } from "../logic/sort-players.ts";
import type { SortKey } from "../logic/sort-players.ts";
import { AttributeValue, GainValue } from "./attribute-value.tsx";
import { bestElevenText, CHOICE_VALUE_TEXT, type ChoiceKey, isRoleColumn } from "./chip-text.ts";
import { columnImage, GameImage, PortraitSlot } from "./game-image.tsx";
import { PositionName } from "./position-name.tsx";
import { rootFontPx } from "./rem.ts";
import { WatchMark } from "./stars.tsx";
import { FLAG_LABELS, formatNumber, formatRating, RANGE_LABELS, TEXT } from "./text.ts";
import { ATTRIBUTE_LABELS } from "./text-attributes.ts";
import { useTableWidths } from "./player-list-widths.ts";

/** Row heights as list.css sets them (td 2.5rem, .player-row 4rem). */
export const ROW_HEIGHT_REM = { table: 2.5, list: 4 } as const;

type TextColumn = keyof typeof TEXT.columns;

const isTextColumn = (key: string): key is TextColumn => key in TEXT.columns;

const isRangeField = (key: string): key is keyof typeof RANGE_LABELS => key in RANGE_LABELS;

const isChoiceKey = (key: string): key is ChoiceKey => key in CHOICE_VALUE_TEXT;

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
  /** Where the list's vertical scroll starts, restored from an earlier visit to the view. */
  readonly initialOffset: number;
  /** Remembers the list's vertical scroll as it moves. */
  readonly onScrollOffset: (offset: number) => void;
  readonly dispatch: Dispatch<ScoutAction>;
}

const OVERSCAN_ROWS = 12;

export const useRows = (count: number, rowHeightRem: number, initialOffset: number) => {
  const scrollRef = useRef<HTMLDivElement>(null);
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

/**
 * The stars before the name, where a cut-off name cannot hide them: the game's shortlist in its own
 * colour, the own list outlined in the accent colour, side by side for a player on both.
 */
export const ShortlistStar = ({ player, watched }: ListMarks) => (
  <>
    {player.shortlisted ? (
      <span className="shortlist-mark" aria-hidden="true">
        {TEXT.shortlistedMark}
      </span>
    ) : null}
    {watched ? <WatchMark /> : null}
  </>
);

/** The stars in words for screen readers, after the name and a space. */
export const ShortlistWords = ({ player, watched }: ListMarks) => {
  const words = [player.shortlisted ? TEXT.shortlisted : "", watched ? TEXT.watched : ""].filter(
    (word) => word !== "",
  );
  return words.length === 0 ? null : (
    <span className="visually-hidden">{` ${words.join(", ")}`}</span>
  );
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

/** Numbers align right; names, yes / no and the lists' named values read from the left. */
const isNumberColumn = (column: SortKey): boolean =>
  !["name", "bestEleven"].includes(column) &&
  !column.endsWith("Name") &&
  ![isChoiceKey, isFlagKey, isRoleColumn].some((isNamed) => isNamed(column));

const SortMark = (props: { column: SortKey; sort: ScoutSort }) => (
  <span aria-hidden="true" className="sort-mark">
    {props.sort.key === props.column ? TEXT.sortMark[props.sort.direction] : ""}
  </span>
);

const HeaderCell = ({
  column,
  label,
  sort,
  dispatch,
}: { column: SortKey; label: string } & Pick<ListProps, "sort" | "dispatch">) => (
  <th
    scope="col"
    aria-sort={sort.key === column ? sort.direction : undefined}
    className={isNumberColumn(column) ? "num" : ""}
  >
    <button
      type="button"
      className="sort-button"
      onClick={() => {
        dispatch({ type: "sort-changed", key: column });
      }}
    >
      {/* In a number column the mark goes first, so the heading ends where the right-aligned values end. */}
      {isNumberColumn(column) ? <SortMark column={column} sort={sort} /> : null}
      <span className="sort-label">{label}</span>
      {isNumberColumn(column) ? null : <SortMark column={column} sort={sort} />}
    </button>
  </th>
);

const TableRow = ({
  player,
  watched,
  index,
  columns,
  ratingCode,
  dispatch,
}: ListMarks & {
  index: number;
  columns: readonly SortKey[];
  ratingCode: number | null;
  dispatch: Dispatch<ScoutAction>;
}) => (
  <tr aria-rowindex={index + 2}>
    <th scope="row">
      <button
        type="button"
        className="link-button"
        data-player-id={player.id}
        onClick={() => {
          dispatch({ type: "player-opened", id: player.id });
        }}
      >
        <PortraitSlot player={player} />
        <ShortlistStar player={player} watched={watched} />
        {player.name}
        <ShortlistWords player={player} watched={watched} />
      </button>
    </th>
    {columns.slice(1).map((column) => (
      <td key={column} className={isNumberColumn(column) ? "num" : ""}>
        <ColumnValue player={player} column={column} ratingCode={ratingCode} />
      </td>
    ))}
  </tr>
);

const Spacer = ({ height, columns }: { height: number; columns: number }) =>
  height > 0 ? (
    <tr aria-hidden="true" style={{ height }}>
      {/* oxlint-disable-next-line jsx-a11y/control-has-associated-label -- an empty spacer, hidden */}
      <td colSpan={columns} />
    </tr>
  ) : null;

/** A cell's text for its width, null for a rating cell. */
const widthText = (player: Player, column: SortKey): string | null =>
  columnText(player, column, null);

const ColumnGroup = ({ widths }: { widths: readonly number[] | null }) =>
  widths === null ? null : (
    <colgroup>
      {widths.map((width, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- one col per column, in column order
        <col key={index} style={{ width }} />
      ))}
    </colgroup>
  );

const TableHeader = (props: {
  readonly columns: readonly SortKey[];
  readonly label: (column: SortKey) => string;
  readonly sort: ScoutSort;
  readonly dispatch: Dispatch<ScoutAction>;
}): JSX.Element => (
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

export const PlayerTable = (props: ListProps): JSX.Element => {
  const { players, allPlayers, sort, columns, ratingCode, ratingName, currency, dispatch } = props;
  const { scrollRef, items, before, after } = useRows(
    players.length,
    ROW_HEIGHT_REM.table,
    props.initialOffset,
  );
  const label = useCallback(
    (column: SortKey) => columnLabel(column, ratingName, currency),
    [ratingName, currency],
  );
  const tableRef = useRef<HTMLTableElement>(null);
  const { widths, style } = useTableWidths({
    table: tableRef,
    drawn: items.length > 0,
    rows: allPlayers,
    columns,
    label,
    text: widthText,
    watchedIds: props.watchedIds,
  });
  return (
    <div
      ref={scrollRef}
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
        <ColumnGroup widths={widths} />
        <TableHeader columns={columns} label={label} sort={sort} dispatch={dispatch} />
        <tbody>
          <Spacer height={before} columns={columns.length} />
          {items.map((item) => {
            const player = players[item.index];
            return player === undefined ? null : (
              <TableRow
                key={player.id}
                player={player}
                watched={props.watchedIds.has(player.id)}
                index={item.index}
                columns={columns}
                ratingCode={ratingCode}
                dispatch={dispatch}
              />
            );
          })}
          <Spacer height={after} columns={columns.length} />
        </tbody>
      </table>
    </div>
  );
};
