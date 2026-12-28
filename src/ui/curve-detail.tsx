// The large development chart in its dialog: axes, marks, legend and the data table for screen
// readers, read at an age by its slider.
import { useCallback, useState } from "react";
import type { CSSProperties, RefCallback } from "react";
import type { CurveChart } from "../logic/curve-chart.ts";
import { FieldHelp } from "./field-help.tsx";
import { formatNumber, TEXT } from "./text.ts";
import { CHART_READING_TEXT } from "./text-chart-reading.ts";
import { HELP_TEXT } from "./text-help.ts";
import { chartSize, percent } from "./curve-shared.tsx";
import type { ChartPoint } from "./curve-shared.tsx";

/** Room in viewBox units between a label and its axis, a mark or the chart's edge. */
const GAP = 6;
const LABEL_LINE = 14;

/** The level's title turned along the y axis, its middle at the plot's: x and y in viewBox units. */
const levelTitleAt = (plot: CurveChart["plot"]) => ({
  x: GAP + LABEL_LINE / 2,
  y: (plot.top + plot.bottom) / 2,
});

/**
 * Grid lines at the value ticks, the ticks' labels, both axes, the ages' title, and the level's title
 * turned along its axis, as charts set it (owner, 2026-11-11).
 */
export const ChartAxes = ({
  chart: { plot, valueTicks, ageTicks },
  level,
  levelRef,
}: {
  chart: CurveChart;
  level: string;
  levelRef: RefCallback<SVGTextElement>;
}) => (
  <>
    {valueTicks.map(({ label, at }) => (
      <g key={label}>
        <line className="grid" x1={plot.left} x2={plot.right} y1={at} y2={at} />
        <text x={plot.left - GAP} y={at} textAnchor="end" dominantBaseline="middle">
          {formatNumber(label)}
        </text>
      </g>
    ))}
    {ageTicks.map(({ label, at }) => (
      <text key={label} x={at} y={plot.bottom + LABEL_LINE + GAP} textAnchor="middle">
        {label}
      </text>
    ))}
    <path
      className="axis"
      d={`M${String(plot.left)},${String(plot.top)}V${String(plot.bottom)}H${String(plot.right)}`}
    />
    <text
      className="axis-title"
      x={(plot.left + plot.right) / 2}
      y={plot.bottom + 2 * LABEL_LINE + GAP + 2}
      textAnchor="middle"
    >
      {TEXT.card.curveAge}
    </text>
    <text
      ref={levelRef}
      className="axis-title"
      x={levelTitleAt(plot).x}
      y={levelTitleAt(plot).y}
      transform={`rotate(-90 ${String(levelTitleAt(plot).x)} ${String(levelTitleAt(plot).y)})`}
      textAnchor="middle"
      dominantBaseline="middle"
    >
      {level}
    </text>
  </>
);

/** A polyline's points through `part`. */
const polylinePoints = (part: readonly Pick<ChartPoint, "x" | "y">[]): string =>
  part.map(({ x, y }) => `${String(x)},${String(y)}`).join(" ");

/** Half the size of the season's mark on the curve: a diamond, unlike the peak's round dot. */
const NOW_MARK = 5;

/**
 * The peak's ages shaded, the season's age as a dashed line with a diamond where it meets the curve,
 * the curve, and the peak's dot; with his career's end, a line after his last season and the ages past it
 * faded. Nothing is labelled on the chart: the legend under it names each mark.
 */
export const ChartMarks = ({ chart }: { chart: CurveChart }) => {
  const { plot, points, peak, now, plateau, retirement } = chart;
  const age = retirement?.age ?? Infinity;
  // Both parts of the curve meet on the line: his career runs to the end of his last season.
  const meeting = retirement === undefined ? [] : [retirement];
  return (
    <>
      <rect
        className="plateau"
        x={plateau.left}
        y={plot.top}
        width={plateau.right - plateau.left}
        height={plot.bottom - plot.top}
      />
      {now === undefined ? null : (
        <line className="now" x1={now.x} x2={now.x} y1={plot.top} y2={plot.bottom} />
      )}
      {retirement === undefined ? null : (
        <>
          <line
            className="retirement"
            x1={retirement.x}
            x2={retirement.x}
            y1={plot.top}
            y2={plot.bottom}
          />
          <polyline
            className="curve past-career"
            points={polylinePoints([...meeting, ...points.filter((point) => point.age > age)])}
          />
        </>
      )}
      <polyline
        className="curve"
        points={polylinePoints([...points.filter((point) => point.age <= age), ...meeting])}
      />
      <circle className="peak" cx={peak.x} cy={peak.y} r={GAP / 2 + 1} />
      {now === undefined ? null : (
        <path
          className="now-mark"
          d={`M${String(now.x)},${String(now.y - NOW_MARK)}l${String(NOW_MARK)},${String(NOW_MARK)}l${String(-NOW_MARK)},${String(NOW_MARK)}l${String(-NOW_MARK)},${String(-NOW_MARK)}z`}
        />
      )}
    </>
  );
};

/** The age read on the chart: a line across the plot and a dot on the curve, over the other marks. */
export const ReadingMark = ({ chart, point }: { chart: CurveChart; point: ChartPoint }) => (
  <g className="reading-mark">
    <line x1={point.x} x2={point.x} y1={chart.plot.top} y2={chart.plot.bottom} />
    <circle cx={point.x} cy={point.y} r={GAP / 2 + 1} />
  </g>
);

/** What the chart's y measures: his OVR with a career, the curve's relative level without one. */
export const levelName = (chart: CurveChart): string =>
  chart.kind === "ovr" ? TEXT.card.curveOvr : TEXT.card.curveValue;

/**
 * Every age with the chart's value, for screen readers. Hidden by a wrapper: a table keeps its rows'
 * height whatever height it is given, and iOS Safari let a dialog scroll through it.
 */
export const ChartTable = ({ chart }: { chart: CurveChart }) => (
  <div className="visually-hidden">
    <table>
      <caption>{TEXT.card.curve}</caption>
      <thead>
        <tr>
          <th scope="col">{TEXT.card.curveAge}</th>
          <th scope="col">{levelName(chart)}</th>
        </tr>
      </thead>
      <tbody>
        {chart.points.map(({ age, value }) => (
          <tr key={age}>
            <th scope="row">{age}</th>
            <td>{formatNumber(value)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

/** A legend item's sample of its mark, drawn as on the chart. */
const LegendMark = ({ kind }: { kind: "now" | "plateau" | "peak" | "retirement" }) => (
  <svg className="legend-mark" viewBox="0 0 24 16" aria-hidden="true">
    {kind === "retirement" ? (
      <>
        <polyline className="curve past-career" points="13,8 24,8" />
        <line className="retirement" x1={12} x2={12} y1={0} y2={16} />
      </>
    ) : kind === "now" ? (
      <>
        <line className="now" x1={12} x2={12} y1={0} y2={16} />
        <path className="now-mark" d="M12,3l5,5l-5,5l-5,-5z" />
      </>
    ) : kind === "plateau" ? (
      <rect className="plateau" x={2} y={1} width={20} height={14} />
    ) : (
      <circle className="peak" cx={12} cy={8} r={4} />
    )}
  </svg>
);

/**
 * Each mark of the chart named once: the season's age and phase, the peak's ages, the peak, his career's
 * end.
 */
export const ChartLegend = ({ chart }: { chart: CurveChart }) => {
  const { peak, now, plateau, kind, retirement } = chart;
  return (
    <ul className="chart-legend">
      {now === undefined ? null : (
        <li>
          <LegendMark kind="now" />
          <span className="legend-words">
            {TEXT.card.legendNow(
              now.age,
              TEXT.card.curvePhases[chart.phase],
              kind === "ovr" ? now.value : null,
            )}
          </span>
        </li>
      )}
      <li>
        <LegendMark kind="plateau" />
        <span className="legend-words">
          {TEXT.card.legendPlateau(plateau.from, plateau.to)}
          <FieldHelp
            label={TEXT.card.legendPlateau(plateau.from, plateau.to)}
            text={HELP_TEXT.curvePhase}
          />
        </span>
      </li>
      <li>
        <LegendMark kind="peak" />
        <span className="legend-words">
          {TEXT.card.legendPeak(peak.age, peak.value, kind === "ovr")}
        </span>
      </li>
      {retirement === undefined ? null : (
        <li>
          <LegendMark kind="retirement" />
          <span className="legend-words">
            {CHART_READING_TEXT.legendRetirement(retirement.age)}
            <FieldHelp
              label={CHART_READING_TEXT.legendRetirement(retirement.age)}
              text={CHART_READING_TEXT.retirementHelp(retirement.retirementAge)}
            />
          </span>
        </li>
      )}
    </ul>
  );
};

/** Half the "?"'s height past the level's title, in viewBox units: the glyph at 13 units of text. */
const HELP_HALF = 7;

/**
 * Where the level's "?" goes over the chart, in shares of its box: on the turned title's line, just past
 * its top end, read as the word after it. Until the title is measured the "?" sits at its middle.
 */
export const useLevelHelpPlace = (chart: CurveChart) => {
  const [length, setLength] = useState(0);
  // Measured whenever the title's box changes: a closed dialog draws nothing, so the first measure, before
  // it opens, is 0 in WebKit.
  const levelRef = useCallback((title: SVGTextElement | null) => {
    if (title === null) return undefined;
    const observer = new ResizeObserver(() => {
      setLength(title.getComputedTextLength());
    });
    observer.observe(title);
    return () => {
      observer.disconnect();
    };
  }, []);
  const { width, height } = chartSize(chart);
  const at = levelTitleAt(chart.plot);
  const place: CSSProperties = {
    left: percent(at.x / width),
    top: percent((at.y - length / 2 - GAP - HELP_HALF) / height),
  };
  return { levelRef, place };
};
