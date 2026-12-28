// The card's compact development chart, read by touch and keys, and its large version in a dialog.
import { useCallback, useRef, useState } from "react";
import type { CSSProperties, JSX, PointerEvent } from "react";
import type { CurveChart } from "../logic/curve-chart.ts";
import { readIndexAt, steppedReadIndex } from "../logic/curve-chart.ts";
import {
  ChartAxes,
  ChartLegend,
  ChartMarks,
  ChartTable,
  levelName,
  ReadingMark,
  useLevelHelpPlace,
} from "./curve-detail.tsx";
import { FieldHelp } from "./field-help.tsx";
import { ModalDialog } from "./modal-dialog.tsx";
import { TEXT } from "./text.ts";
import { CHART_READING_TEXT } from "./text-chart-reading.ts";
import { HELP_TEXT } from "./text-help.ts";
import { chartSize, percent, readingWords } from "./curve-shared.tsx";

/** A box in shares of a chart or plot of the given size. */
const shareBox = (
  box: {
    readonly left: number;
    readonly right: number;
    readonly top: number;
    readonly bottom: number;
  },
  width: number,
  height: number,
): CSSProperties => ({
  left: percent(box.left / width),
  top: percent(box.top / height),
  width: percent((box.right - box.left) / width),
  height: percent((box.bottom - box.top) / height),
});

/** The plot's box in shares of the chart's: where the reading area lies over it. */
const plotBox = (chart: CurveChart): CSSProperties => {
  const { width, height } = chartSize(chart);
  return shareBox(chart.plot, width, height);
};

/**
 * A slider laid over the plot (owner, 2026-11-13): a finger or the pressed mouse along it, or the mouse
 * over it, reads the nearest age; the arrows step a year, Home and End go to either end. Sideways only,
 * so a finger up or down still scrolls the dialog.
 */
const ReadingArea = (props: {
  chart: CurveChart;
  index: number | null;
  onRead: (index: number) => void;
  box?: CSSProperties;
}) => {
  const { chart, index, onRead } = props;
  const current = index === null ? (chart.now ?? chart.points[0]) : chart.points[index];
  const readAt = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    onRead(readIndexAt(chart, (event.clientX - box.left) / box.width));
  };
  return (
    <div
      className="reading-area"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a range input maps the pointer with its thumb's inset, and iOS Safari moves it only by dragging the thumb, not by a touch along the track
      role="slider"
      tabIndex={0}
      aria-label={CHART_READING_TEXT.label}
      aria-valuemin={chart.points[0]?.age}
      aria-valuemax={chart.points.at(-1)?.age}
      aria-valuenow={current?.age}
      aria-valuetext={current === undefined ? undefined : readingWords(chart, current)}
      style={props.box ?? plotBox(chart)}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        readAt(event);
      }}
      onPointerMove={(event) => {
        if (event.pointerType === "mouse" || event.buttons !== 0) readAt(event);
      }}
      onKeyDown={(event) => {
        const next = steppedReadIndex(chart, index, event.key);
        if (next === null) return;
        event.preventDefault();
        onRead(next);
      }}
    />
  );
};

/** The card's compact chart: a board-sized plot with the past solid, the forecast dashed. */
const CARD_CHART = { width: 320, height: 146, left: 14, right: 306, top: 18, bottom: 122 } as const;
/** The plot's axis line, a little wider than the points, and the baseline of the ages under it. */
const CARD_AXIS = { left: 8, right: 312, y: 126 } as const;
const CHART_AGE_Y = 143;

interface CompactPoint {
  readonly age: number;
  readonly value: number;
  readonly x: number;
  readonly y: number;
}

const compactPoints = (chart: CurveChart): readonly CompactPoint[] => {
  const { plot } = chart;
  const ages = chart.points.map((point) => point.age);
  const first = ages[0] ?? 0;
  const last = ages.at(-1) ?? first;
  const ageSpan = Math.max(last - first, 1);
  const valueSpan = Math.max(plot.bottom - plot.top, 1);
  const xOf = (age: number) =>
    CARD_CHART.left + ((age - first) / ageSpan) * (CARD_CHART.right - CARD_CHART.left);
  const yOf = (y: number) =>
    CARD_CHART.top + ((y - plot.top) / valueSpan) * (CARD_CHART.bottom - CARD_CHART.top);
  return chart.points.map(({ age, value, y }) => ({ age, value, x: xOf(age), y: yOf(y) }));
};

const pathOf = (points: readonly CompactPoint[]): string =>
  points
    .map(({ x, y }, index) => `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join("");

const compactBox = (): CSSProperties => shareBox(CARD_CHART, CARD_CHART.width, CARD_CHART.height);

/** The ages and values of the card chart, split at today into the past and the forecast. */
const compactChart = (chart: CurveChart) => {
  const points = compactPoints(chart);
  const at = (age: number) => points.find((point) => point.age === age);
  const now = chart.now === undefined ? undefined : at(chart.now.age);
  const peak = at(chart.peak.age);
  const todayAge = now?.age ?? Number.POSITIVE_INFINITY;
  const past = now === undefined ? points : points.filter((point) => point.age <= todayAge);
  const forecast = now === undefined ? [] : points.filter((point) => point.age >= todayAge);
  return { points, now, peak, past, forecast };
};

const labelAbove = (point: CompactPoint): number => Math.max(point.y - 14, CARD_CHART.top - 4);
const labelBelow = (point: CompactPoint): number => Math.min(point.y + 20, CHART_AGE_Y - 6);
const labelX = (point: CompactPoint): number =>
  Math.min(Math.max(point.x, 44), CARD_CHART.width - 44);

/** The compact plot, its marks and labels, and the age ends under it. */
const CompactPlot = ({ chart, read }: { chart: CurveChart; read: number | null }) => {
  const { points, now, peak, past, forecast } = compactChart(chart);
  const point = read === null ? undefined : points[read];
  const firstAge = points[0]?.age ?? 0;
  const lastAge = points.at(-1)?.age ?? firstAge;
  const label =
    now === undefined || peak === undefined
      ? TEXT.card.curve
      : TEXT.card.curveSummary(now.value, peak.value);
  return (
    <svg
      viewBox={`0 0 ${String(CARD_CHART.width)} ${String(CARD_CHART.height)}`}
      role="img"
      aria-label={label}
    >
      <line
        className="chart-axis"
        x1={CARD_AXIS.left}
        x2={CARD_AXIS.right}
        y1={CARD_AXIS.y}
        y2={CARD_AXIS.y}
      />
      {past.length > 0 ? <path className="chart-past" d={pathOf(past)} /> : null}
      {forecast.length > 1 ? <path className="chart-next" d={pathOf(forecast)} /> : null}
      {peak === undefined ? null : (
        <>
          <circle className="chart-peak" cx={peak.x} cy={peak.y} r={6} />
          <text className="chart-label" x={labelX(peak)} y={labelAbove(peak)} textAnchor="middle">
            {TEXT.card.curvePeak(peak.value)}
          </text>
        </>
      )}
      {now === undefined ? null : (
        <>
          <circle className="chart-today" cx={now.x} cy={now.y} r={6} />
          <text className="chart-label" x={labelX(now)} y={labelBelow(now)} textAnchor="middle">
            {TEXT.card.curveNow(now.value)}
          </text>
        </>
      )}
      {point === undefined ? null : (
        <g className="reading-mark">
          <line x1={point.x} x2={point.x} y1={CARD_CHART.top} y2={CARD_CHART.bottom} />
          <circle cx={point.x} cy={point.y} r={6} />
        </g>
      )}
      <text className="chart-age" x={CARD_CHART.left} y={CHART_AGE_Y}>
        {TEXT.years(firstAge)}
      </text>
      <text className="chart-age" x={CARD_CHART.right} y={CHART_AGE_Y} textAnchor="end">
        {TEXT.years(lastAge)}
      </text>
    </svg>
  );
};

/**
 * The development chart on the card between two lines, read by touch and keys, with the large chart
 * behind its "Powiększ wykres".
 */
export const DevelopmentChart = ({
  name,
  chart,
}: {
  name: string;
  chart: CurveChart;
}): JSX.Element => {
  const [open, setOpen] = useState(false);
  const [read, setRead] = useState<number | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const returnFocus = useCallback(() => button.current, []);
  const point = read === null ? undefined : chart.points[read];
  const help =
    chart.kind === "ovr" ? HELP_TEXT.ovrCurve(chart.peak.age) : HELP_TEXT.curve(chart.peak.age);
  return (
    <figure className="card-chart">
      <figcaption className="card-chart-head">
        <span className="card-chart-title">{TEXT.card.curve}</span>
        <FieldHelp label={TEXT.card.curve} text={help} />
        <span className="quiet">{TEXT.card.curvePhases[chart.phase]}</span>
        <button
          ref={button}
          type="button"
          className="link-button card-chart-open"
          aria-haspopup="dialog"
          aria-label={TEXT.card.showCurve(name)}
          onClick={() => {
            setOpen(true);
          }}
        >
          {TEXT.card.curveOpen}
        </button>
      </figcaption>
      <div className="card-chart-plot">
        <CompactPlot chart={chart} read={read} />
        <ReadingArea chart={chart} index={read} onRead={setRead} box={compactBox()} />
      </div>
      <p className="chart-reading" aria-hidden="true">
        {point === undefined ? CHART_READING_TEXT.shortHint : readingWords(chart, point)}
      </p>
      {open ? (
        <ModalDialog
          title={TEXT.card.curveTitle(name)}
          className="curve"
          returnFocus={returnFocus}
          onClose={() => {
            setOpen(false);
          }}
        >
          <CurveFigure chart={chart} />
        </ModalDialog>
      ) : null}
    </figure>
  );
};

/**
 * The large chart in its dialog: the level's title along the axis and its "?" past the title, the
 * legend under it, and the data in a table for screen readers.
 */
const CurveFigure = ({ chart }: { chart: CurveChart }): JSX.Element => {
  const level = levelName(chart);
  const { levelRef, place } = useLevelHelpPlace(chart);
  const [read, setRead] = useState<number | null>(null);
  const point = read === null ? undefined : chart.points[read];
  return (
    <figure className="curve-chart">
      <div className="chart-plot">
        <svg viewBox={chart.viewBox} aria-hidden="true">
          <ChartAxes chart={chart} level={level} levelRef={levelRef} />
          <ChartMarks chart={chart} />
          {point === undefined ? null : <ReadingMark chart={chart} point={point} />}
        </svg>
        {/* A button cannot sit in the hidden svg: it goes over it, where the title ends. */}
        <span className="level-help" style={place}>
          <FieldHelp
            label={level}
            text={chart.kind === "ovr" ? HELP_TEXT.ovrLevel : HELP_TEXT.curveLevel}
          />
        </span>
        <ReadingArea chart={chart} index={read} onRead={setRead} />
      </div>
      {/* The slider tells a screen reader the same. */}
      <p className="chart-reading" aria-hidden="true">
        {point === undefined ? CHART_READING_TEXT.hint : readingWords(chart, point)}
      </p>
      <figcaption>
        <ChartLegend chart={chart} />
      </figcaption>
      <ChartTable chart={chart} />
    </figure>
  );
};
