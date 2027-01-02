import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { DIMENSION_LABELS, DIMENSIONS } from "@membership/shared/dimensions";
import type { DimensionScores } from "@membership/shared/scoring";
import { cn } from "@meldgrove/ui/utils";
import { useFormatter } from "./format";
import { useLocale } from "./i18n";

/*
 * The charts of both apps. Rules they share: a missing score is a gap, never
 * zero; a series is told apart by its line style and its label, not only by
 * color; charts are hidden from screen readers, so every page shows the same
 * numbers as text or in a table next to them.
 *
 * Drawn as plain SVG: a chart library was half of what a phone had to load
 * before it could show the start page.
 */

/** The three series of a score chart, always in this order, color and line style. */
export const SERIES = {
  now: { color: "var(--series-now)", dash: undefined, width: 2.5 },
  before: { color: "var(--series-before)", dash: "2 4", width: 2 },
  peers: { color: "var(--series-peers)", dash: "8 4", width: 2 },
} as const;
export type SeriesKey = keyof typeof SERIES;
export type ScoreSeries = { key: SeriesKey; label: string; scores: DimensionScores };

/** A line sample and its name, as in the chart. */
export function SeriesLegend(props: { series: { key: SeriesKey; label: string }[]; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm", props.className)}>
      {props.series.map(({ key, label }) => (
        <li key={key} className="flex items-center gap-2">
          <SeriesMark series={key} />
          {label}
        </li>
      ))}
    </ul>
  );
}

export function SeriesMark({ series }: { series: SeriesKey }) {
  const { color, dash, width } = SERIES[series];
  return (
    <svg width="22" height="8" aria-hidden="true" className="shrink-0">
      <line
        x1="1"
        y1="4"
        x2="21"
        y2="4"
        stroke={color}
        strokeWidth={width}
        strokeDasharray={dash}
        strokeLinecap="round"
      />
    </svg>
  );
}

function TooltipBox(props: {
  title: ReactNode;
  rows: { mark?: ReactNode; label: ReactNode; value: ReactNode }[];
}) {
  return (
    <div className="bg-popover text-popover-foreground min-w-36 rounded-lg border px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-medium">{props.title}</p>
      {props.rows.map((row, index) => (
        <p key={index} className="flex items-center gap-2">
          {row.mark}
          <span className="text-muted-foreground">{row.label}</span>
          <span className="ml-auto pl-3 font-medium tabular-nums">{row.value}</span>
        </p>
      ))}
    </div>
  );
}

type Size = { width: number; height: number };

/**
 * A box that fills its class, with an SVG drawn in real pixels (so texts keep
 * their size), and a tooltip for the value under the pointer.
 */
function Chart(props: {
  className: string;
  /** Which value a position belongs to. */
  indexAt: (x: number, y: number, size: Size) => number | null;
  tooltip: (index: number) => ReactNode;
  children: (size: Size, active: number | null) => ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);

  useLayoutEffect(() => {
    const element = box.current!;
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = element;
      setSize((old) => (old.width === width && old.height === height ? old : { width, height }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const open = pointer !== null;
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => event.key === "Escape" && setPointer(null);
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [open]);

  const follow = (event: PointerEvent) => {
    const { left, top } = box.current!.getBoundingClientRect();
    setPointer({ x: event.clientX - left, y: event.clientY - top });
  };
  const active = pointer && props.indexAt(pointer.x, pointer.y, size);
  // Beside the pointer, on the side with more room.
  const right = pointer !== null && pointer.x > size.width / 2;
  return (
    <div
      ref={box}
      className={cn("relative text-xs", props.className)}
      onPointerMove={follow}
      onPointerDown={follow}
      onPointerLeave={() => setPointer(null)}
    >
      {size.width > 0 ? (
        <svg width={size.width} height={size.height} className="absolute inset-0 overflow-visible">
          {props.children(size, active)}
        </svg>
      ) : null}
      {pointer && active !== null ? (
        <div
          className="pointer-events-none absolute z-10"
          style={{
            top: Math.max(0, pointer.y - 24),
            ...(right ? { right: size.width - pointer.x + 12 } : { left: pointer.x + 12 }),
          }}
        >
          {props.tooltip(active)}
        </div>
      ) : null}
    </div>
  );
}

// ---- Radar

const SCALE = [1, 2, 3, 4, 5];
/** Room for the longest name, so none is cut on a phone. */
const RADAR_MARGIN = { x: 74, y: 24 };

type Point = { x: number; y: number };
/** A point on the axis of a dimension; the first one points up. */
function onAxis(index: number, radius: number): Point {
  const angle = (index / DIMENSIONS.length) * 2 * Math.PI;
  return { x: Math.sin(angle) * radius, y: -Math.cos(angle) * radius };
}
const toPath = (points: Point[]) => points.map(({ x, y }) => `${x},${y}`).join("L");

/** One series around the center. A missing value leaves a gap. */
function RadarSeries(props: { series: SeriesKey; scores: DimensionScores; radius: number }) {
  const { color, dash, width } = SERIES[props.series];
  const points = DIMENSIONS.map((dimension, index) => {
    const score = props.scores[dimension];
    return score === null ? null : onAxis(index, ((score - 1) / 4) * props.radius);
  });
  const complete = points.every((point) => point !== null);
  // Begin after a gap, so the line can run past the last axis to the first.
  const start = complete ? 0 : points.indexOf(null) + 1;
  let path = "";
  let pen = false;
  for (let step = 0; step < points.length; step++) {
    const point = points[(start + step) % points.length];
    if (point) path += `${pen ? "L" : "M"}${point.x},${point.y}`;
    pen = Boolean(point);
  }
  return (
    <g>
      <path
        d={complete ? `${path}Z` : path}
        fill={complete && props.series === "now" ? color : "none"}
        fillOpacity={0.14}
        stroke={color}
        strokeWidth={width}
        strokeDasharray={dash}
        strokeLinejoin="round"
      />
      {points.map((point, index) =>
        point && (props.series === "now" || !complete) ? (
          <circle
            key={index}
            cx={point.x}
            cy={point.y}
            r={props.series === "now" ? 4 : 2.5}
            fill={color}
            stroke="var(--card)"
            strokeWidth={1.5}
          />
        ) : null,
      )}
    </g>
  );
}

/** The seven dimensions on a scale of 1 to 5. */
export function ScoreRadar(props: {
  series: ScoreSeries[];
  /** Off when the page names the series itself, e.g. on switches. */
  legend?: boolean;
  className?: string;
}) {
  const locale = useLocale();
  const format = useFormatter();
  // Drawn back to front, so the current scores lie on top.
  const drawn = [...props.series].reverse();
  return (
    <figure className={props.className}>
      <div aria-hidden="true">
        <Chart
          className="mx-auto aspect-[5/4] max-h-96 w-full"
          indexAt={(x, y, { width, height }) => {
            const angle = Math.atan2(x - width / 2, height / 2 - y) / (2 * Math.PI);
            return Math.round((angle + 1) * DIMENSIONS.length) % DIMENSIONS.length;
          }}
          tooltip={(index) => {
            const dimension = DIMENSIONS[index]!;
            return (
              <TooltipBox
                title={DIMENSION_LABELS[dimension][locale]}
                rows={props.series.map(({ key, label, scores }) => ({
                  mark: <SeriesMark series={key} />,
                  label,
                  value: format.score(scores[dimension]),
                }))}
              />
            );
          }}
        >
          {({ width, height }, active) => {
            const radius = Math.max(0, Math.min(width / 2 - RADAR_MARGIN.x, height / 2 - RADAR_MARGIN.y));
            return (
              <g transform={`translate(${width / 2},${height / 2})`}>
                <g className="stroke-border" fill="none">
                  {SCALE.map((value) => (
                    <path
                      key={value}
                      d={`M${toPath(DIMENSIONS.map((_, index) => onAxis(index, ((value - 1) / 4) * radius)))}Z`}
                    />
                  ))}
                  {DIMENSIONS.map((dimension, index) => {
                    const { x, y } = onAxis(index, radius);
                    return <line key={dimension} x2={x} y2={y} strokeWidth={index === active ? 2 : 1} />;
                  })}
                </g>
                {SCALE.map((value) => (
                  <text
                    key={value}
                    x={2}
                    y={-((value - 1) / 4) * radius}
                    fontSize={10}
                    className="fill-muted-foreground/50"
                  >
                    {value}
                  </text>
                ))}
                {DIMENSIONS.map((dimension, index) => {
                  const { x } = onAxis(index, radius + 8);
                  const { y } = onAxis(index, radius + 11);
                  return (
                    <text
                      key={dimension}
                      x={x}
                      y={y}
                      fontSize={12}
                      dominantBaseline="central"
                      textAnchor={Math.abs(x) < 1 ? "middle" : x > 0 ? "start" : "end"}
                      className="fill-foreground"
                    >
                      {DIMENSION_LABELS[dimension][locale]}
                    </text>
                  );
                })}
                {drawn.map(({ key, scores }) => (
                  <RadarSeries key={key} series={key} scores={scores} radius={radius} />
                ))}
              </g>
            );
          }}
        </Chart>
      </div>
      {props.legend === false ? null : <SeriesLegend series={props.series} className="mt-2" />}
    </figure>
  );
}

// ---- Values over time

/** Five ticks from zero, in round steps, that hold the highest count. */
export function countTicks(highest: number): number[] {
  const rough = Math.max(1, highest / 4);
  const unit = rough < 10 ? 1 : 5 * 10 ** (Math.floor(Math.log10(rough)) - 1);
  const step = Math.ceil(rough / unit) * unit;
  return [0, 1, 2, 3, 4].map((count) => count * step);
}

/** About as wide as a text at this size gets. */
const textWidth = (text: string) => text.length * 6;
const LABEL_GAP = 16;

type Series = {
  values: (number | null)[];
  color: string;
  width?: number;
  dash?: string;
  dots?: { r: number; stroke?: string };
};

/** Bars or lines over labels, with a grid and both axes. */
function TimeChart(props: {
  kind: "bar" | "line";
  labels: string[];
  series: Series[];
  ticks: number[];
  tickLabel: (value: number) => string;
  /** Space left and right of the plot, and between its edge and the first point. */
  space: { left: number; right: number; top: number; inner?: number };
  maxBar?: number;
  className: string;
  tooltip: (index: number) => ReactNode;
}) {
  const { labels, series, ticks, space } = props;
  const inner = space.inner ?? 0;
  const bars = props.kind === "bar";
  /** The width of a value and the middle of each. */
  const columns = (width: number) => {
    const plot = Math.max(0, width - space.left - space.right - 2 * inner);
    const step = bars ? plot / labels.length : plot / Math.max(1, labels.length - 1);
    const first = space.left + inner + (bars || labels.length === 1 ? (bars ? step : plot) / 2 : 0);
    return { step, center: (index: number) => first + index * step };
  };
  return (
    <div aria-hidden="true">
      <Chart
        className={cn("w-full", props.className)}
        indexAt={(x, y, { width, height }) => {
          if (labels.length === 0 || x < space.left || x > width - space.right + 8 || y > height) return null;
          const { step, center } = columns(width);
          return Math.min(labels.length - 1, Math.max(0, Math.round((x - center(0)) / (step || 1))));
        }}
        tooltip={props.tooltip}
      >
        {({ width, height }, active) => {
          const { step, center } = columns(width);
          const bottom = height - 30;
          const [low, high] = [ticks[0]!, ticks.at(-1)!];
          const at = (value: number) => bottom - ((value - low) / (high - low)) * (bottom - space.top);
          const room = Math.max(0, ...labels.map(textWidth)) + LABEL_GAP;
          const every = Math.max(1, Math.ceil(room / (step || room)));
          const bar = Math.min(props.maxBar ?? 28, (step * 0.8 - 2 * (series.length - 1)) / series.length);
          const group = bar * series.length + 2 * (series.length - 1);
          return (
            <>
              {ticks.map((tick) => (
                <g key={tick}>
                  <line
                    x1={space.left}
                    x2={width - space.right}
                    y1={at(tick)}
                    y2={at(tick)}
                    className="stroke-border/50"
                  />
                  <text
                    x={space.left - 8}
                    y={at(tick)}
                    textAnchor="end"
                    dominantBaseline="central"
                    className="fill-muted-foreground"
                  >
                    {props.tickLabel(tick)}
                  </text>
                </g>
              ))}
              {labels.map((label, index) =>
                // The newest always has its label.
                (labels.length - 1 - index) % every === 0 ? (
                  <text
                    key={index}
                    x={Math.min(center(index), width - textWidth(label) / 2)}
                    y={bottom + 19}
                    textAnchor="middle"
                    dominantBaseline="central"
                    className="fill-muted-foreground"
                  >
                    {label}
                  </text>
                ) : null,
              )}
              {active === null ? null : bars ? (
                <rect
                  x={center(active) - step / 2}
                  y={space.top}
                  width={step}
                  height={bottom - space.top}
                  className="fill-muted"
                />
              ) : (
                <line
                  x1={center(active)}
                  x2={center(active)}
                  y1={space.top}
                  y2={bottom}
                  className="stroke-border"
                />
              )}
              {series.map(({ values, color, width: stroke = 2, dash, dots }, order) =>
                bars ? (
                  values.map((value, index) => {
                    if (!value) return null;
                    const left = center(index) - group / 2 + order * (bar + 2);
                    const top = at(value);
                    const r = Math.min(4, bar / 2, bottom - top);
                    return (
                      <path
                        key={`${order}-${index}`}
                        fill={color}
                        d={`M${left},${bottom}V${top + r}q0,${-r} ${r},${-r}h${bar - 2 * r}q${r},0 ${r},${r}V${bottom}Z`}
                      />
                    );
                  })
                ) : (
                  <g key={order}>
                    <path
                      fill="none"
                      stroke={color}
                      strokeWidth={stroke}
                      strokeDasharray={dash}
                      d={values
                        .map((value, index) =>
                          value === null
                            ? ""
                            : `${index > 0 && values[index - 1] !== null ? "L" : "M"}${center(index)},${at(value)}`,
                        )
                        .join("")}
                    />
                    {values.map((value, index) =>
                      value !== null && (dots || index === active) ? (
                        <circle
                          key={index}
                          cx={center(index)}
                          cy={at(value)}
                          r={index === active ? 4 : dots!.r}
                          fill={color}
                          stroke={dots?.stroke}
                          strokeWidth={1.5}
                        />
                      ) : null,
                    )}
                  </g>
                ),
              )}
            </>
          );
        }}
      </Chart>
    </div>
  );
}

/** One dimension's score over the rounds, on a scale of 1 to 5. */
export function ScoreTrend(props: {
  points: { label: string; score: number | null }[];
  seriesLabel: string;
  className?: string;
}) {
  const format = useFormatter();
  return (
    <TimeChart
      kind="line"
      className={cn("h-56", props.className)}
      labels={props.points.map((point) => point.label)}
      ticks={SCALE}
      tickLabel={String}
      space={{ left: 40, right: 24, top: 12, inner: 16 }}
      series={[
        {
          values: props.points.map((point) => point.score),
          color: SERIES.now.color,
          width: SERIES.now.width,
          dots: { r: 4, stroke: "var(--card)" },
        },
      ]}
      tooltip={(index) => (
        <TooltipBox
          title={props.points[index]!.label}
          rows={[{ label: props.seriesLabel, value: format.score(props.points[index]!.score) }]}
        />
      )}
    />
  );
}

const COUNT_SPACE = { left: 44, right: 12, top: 8 };

/** Counts over time as bars or a line, one series. */
export function CountChart(props: {
  kind: "bar" | "line";
  data: { label: string; value: number }[];
  seriesLabel: string;
  className?: string;
}) {
  const format = useFormatter();
  const values = props.data.map((entry) => entry.value);
  return (
    <TimeChart
      kind={props.kind}
      className={cn("h-52", props.className)}
      labels={props.data.map((entry) => entry.label)}
      ticks={countTicks(Math.max(0, ...values))}
      tickLabel={format.number}
      space={COUNT_SPACE}
      series={[{ values, color: SERIES.now.color, dots: { r: 4 } }]}
      tooltip={(index) => (
        <TooltipBox
          title={props.data[index]!.label}
          rows={[{ label: props.seriesLabel, value: format.number(values[index]!) }]}
        />
      )}
    />
  );
}

/** Two counts of the same kind over time, e.g. all members and active ones. */
export function CountComparison(props: {
  kind: "bar" | "line";
  data: { label: string; now: number; peers: number }[];
  /** What the two series are, "now" first. */
  labels: { now: string; peers: string };
  className?: string;
}) {
  const format = useFormatter();
  const series = (["now", "peers"] as const).map((key) => ({ key, label: props.labels[key] }));
  return (
    <div>
      <TimeChart
        kind={props.kind}
        className={cn("h-52", props.className)}
        labels={props.data.map((entry) => entry.label)}
        ticks={countTicks(Math.max(0, ...props.data.flatMap(({ now, peers }) => [now, peers])))}
        tickLabel={format.number}
        space={COUNT_SPACE}
        maxBar={16}
        series={series.map(({ key }) => ({
          values: props.data.map((entry) => entry[key]),
          color: SERIES[key].color,
          dash: SERIES[key].dash,
        }))}
        tooltip={(index) => (
          <TooltipBox
            title={props.data[index]!.label}
            rows={series.map(({ key, label }) => ({
              mark: <SeriesMark series={key} />,
              label,
              value: format.number(props.data[index]![key]),
            }))}
          />
        )}
      />
      <div aria-hidden="true">
        {props.kind === "line" ? (
          <SeriesLegend series={series} className="mt-2" />
        ) : (
          <ul className="mt-2 flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm">
            {series.map(({ key, label }) => (
              <li key={key} className="flex items-center gap-2">
                <span className="size-3 rounded-sm" style={{ background: SERIES[key].color }} />
                {label}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
