// Pieces shared by the large development chart and the compact chart on the card: the chart's size
// and the words for a point.
import { pastRetirement } from "../logic/curve-chart.ts";
import type { CurveChart } from "../logic/curve-chart.ts";
import { CHART_READING_TEXT } from "./text-chart-reading.ts";

export type ChartPoint = CurveChart["points"][number];

/** The chart's width and height in viewBox units. */
export const chartSize = (chart: CurveChart) => {
  const [, , width, height] = chart.viewBox.split(" ").map(Number);
  return { width: width ?? 1, height: height ?? 1 };
};

export const percent = (share: number): string => `${String(share * 100)}%`;

/** The words for the chart's value at a point: the age and his OVR, or the curve's level. */
export const readingWords = (chart: CurveChart, point: ChartPoint): string =>
  CHART_READING_TEXT.at(point.age, point.value, chart.kind === "ovr") +
  (pastRetirement(chart, point.age) ? CHART_READING_TEXT.pastRetirement : "");
