import { ArrowUpRight, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { asNumber, asString, toRecords, type Row } from "@/api/transform";
import type { DataSet } from "@/api/types";
import {
  convergenceInsight,
  genreFocusNote,
  genreRoiInsight,
} from "@/lib/insights";
import { formatRoi } from "@/lib/format";
import { colorFor } from "@/lib/palette";
import { pivotSeries } from "@/lib/series";
import { cn } from "@/lib/utils";
import { ChartSkeleton, EmptyState, ErrorState } from "../States";

const ASK_QUESTION =
  "How should I read genre ROI trends over time, and which genres deserve more investment?";

interface GenreRoiExplorerProps {
  dataset?: DataSet;
  isLoading: boolean;
  error?: string | null;
}

function roiLabel(value: number): string {
  return formatRoi(value, value >= 10 ? 1 : 2);
}

function tooltipRowValue(value: number | string | undefined): string {
  return typeof value === "number" ? roiLabel(value) : "—";
}

interface TooltipPayloadEntry {
  name?: string;
  value?: number | string;
}

interface RoiTooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: TooltipPayloadEntry[];
  isFocus: (genre: string) => boolean;
  colorOf: (genre: string) => string;
}

function RoiTooltip({ active, label, payload, isFocus, colorOf }: RoiTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const rows = [...payload]
    .filter((entry) => entry.name !== undefined && typeof entry.value === "number")
    .sort((a, b) => Number(b.value) - Number(a.value));
  if (rows.length === 0) return null;

  return (
    <div className="min-w-[150px] rounded-lg border border-border bg-popover px-3 py-2 shadow-[0_8px_24px_rgba(9,9,11,0.10)]">
      <p className="mb-1.5 border-b border-border/70 pb-1 text-[11px] font-semibold tabular-nums text-foreground">
        {label}
      </p>
      <ul className="space-y-1">
        {rows.map((entry) => {
          const genre = entry.name ?? "";
          return (
            <li
              key={genre}
              className={cn(
                "flex items-center justify-between gap-4 text-xs",
                isFocus(genre) ? "font-medium text-foreground" : "text-muted-foreground",
              )}
            >
              <span className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-2 rounded-full"
                  style={{ background: colorOf(genre) }}
                />
                {genre}
              </span>
              <span className="tabular-nums">{tooltipRowValue(entry.value)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Per-genre mean median ROI across the plotted years, for the legend chips. */
function meanByGenre(records: Row[]): Record<string, number> {
  const totals = new Map<string, { sum: number; count: number }>();
  for (const row of records) {
    const genre = asString(row.genre);
    const value = asNumber(row.median_roi);
    if (!genre || value <= 0) continue;
    const entry = totals.get(genre) ?? { sum: 0, count: 0 };
    entry.sum += value;
    entry.count += 1;
    totals.set(genre, entry);
  }
  return Object.fromEntries(
    Array.from(totals, ([genre, { sum, count }]) => [genre, sum / count]),
  );
}

function peakOf(records: Row[], genre: string): { year: number; value: number } | null {
  let peak: { year: number; value: number } | null = null;
  for (const row of records) {
    if (asString(row.genre) !== genre) continue;
    const value = asNumber(row.median_roi);
    const year = asNumber(row.release_year);
    if (value <= 0) continue;
    if (!peak || value > peak.value) peak = { year, value };
  }
  return peak;
}

/** Sparse five-year ticks keep the long x-axis readable. */
function axisTicks(data: Array<Record<string, string | number>>): number[] | undefined {
  const years = data.map((row) => Number(row.x));
  if (years.length === 0) return undefined;
  const span = years[years.length - 1] - years[0];
  if (span <= 12) return undefined;
  return years.filter((year, index) => year % 5 === 0 || index === 0 || index === years.length - 1);
}

/**
 * The overview's hero chart: all six genre series drawn as context, with the
 * leading genre focused. Chips pin/unpin series for comparison; hovering a
 * chip or pinning a genre surfaces its peak on the plot.
 */
export function GenreRoiExplorer({ dataset, isLoading, error }: GenreRoiExplorerProps) {
  const records = useMemo(() => toRecords(dataset), [dataset]);
  const { data, groups } = useMemo(
    () =>
      pivotSeries(records, {
        xKey: "release_year",
        groupKey: "genre",
        valueKey: "median_roi",
        maxGroups: 6,
      }),
    [records],
  );

  const colorIndex = useMemo(() => {
    const map = new Map<string, string>();
    groups.forEach((group, index) => map.set(group, colorFor(index)));
    return map;
  }, [groups]);
  const colorOf = (genre: string) => colorIndex.get(genre) ?? colorFor(0);

  const [pinned, setPinned] = useState<Set<string>>(() => new Set(groups[0] ? [groups[0]] : []));
  const [hovered, setHovered] = useState<string | null>(null);
  const groupsKey = groups.join("|");

  // Re-focus the leader whenever the data itself changes (e.g. new filters).
  useEffect(() => {
    setPinned(new Set(groups[0] ? [groups[0]] : []));
    setHovered(null);
  }, [groupsKey, groups]);

  const toggle = (genre: string) => {
    setPinned((current) => {
      const next = new Set(current);
      if (next.has(genre)) next.delete(genre);
      else next.add(genre);
      return next;
    });
  };

  const isActive = (genre: string) => pinned.has(genre) || hovered === genre;
  const primary = hovered ?? groups.filter((group) => pinned.has(group))[0] ?? null;

  const means = useMemo(() => meanByGenre(records), [records]);
  const insight = genreRoiInsight(dataset);
  const convergence = convergenceInsight(dataset);
  const focusNote = primary ? genreFocusNote(dataset, primary) : null;
  const peak = primary ? peakOf(records, primary) : null;
  const ticks = axisTicks(data);

  if (isLoading) {
    return (
      <section aria-label="Genre ROI over time" className="overflow-hidden rounded-2xl border bg-card">
        <div className="border-b px-6 py-5">
          <div className="h-4 w-44 animate-pulse rounded bg-muted" />
          <div className="mt-2 h-3 w-72 animate-pulse rounded bg-muted" />
        </div>
        <div className="p-6">
          <ChartSkeleton height={300} />
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section aria-label="Genre ROI over time" className="overflow-hidden rounded-2xl border bg-card">
        <div className="px-6 py-5">
          <ErrorState message={error} />
        </div>
      </section>
    );
  }

  if (data.length === 0) {
    return (
      <section aria-label="Genre ROI over time" className="overflow-hidden rounded-2xl border bg-card">
        <div className="px-6 py-5">
          <EmptyState label="No genre return series for the selected filters." />
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Genre ROI over time"
      className="overflow-hidden rounded-2xl border bg-card shadow-[0_1px_2px_rgba(9,9,11,0.04)]"
    >
      <header className="flex flex-wrap items-start justify-between gap-3 border-b px-6 py-5">
        <div>
          <h2 className="text-sm font-semibold tracking-tight">Genre ROI over time</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Median return by release year — click a genre to focus the plot
          </p>
        </div>
        <Link
          to={`/ask?q=${encodeURIComponent(ASK_QUESTION)}`}
          className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Sparkles className="size-3.5" aria-hidden="true" />
          Ask about this
          <ArrowUpRight className="size-3" aria-hidden="true" />
        </Link>
      </header>

      {(insight || convergence) && (
        <div className="space-y-1 border-b bg-muted/30 px-6 py-3">
          {insight && (
            <p className="flex items-start gap-2 text-xs leading-relaxed text-foreground">
              <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
              {insight}
            </p>
          )}
          {convergence && (
            <p className="pl-[22px] text-xs leading-relaxed text-muted-foreground">{convergence}</p>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5 px-6 pt-4" role="group" aria-label="Focus genres">
        {groups.map((genre) => {
          const active = pinned.has(genre) || hovered === genre;
          const mean = means[genre];
          return (
            <button
              key={genre}
              type="button"
              aria-pressed={pinned.has(genre)}
              onMouseEnter={() => setHovered(genre)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(genre)}
              onBlur={() => setHovered(null)}
              onClick={() => toggle(genre)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors duration-150",
                pinned.has(genre)
                  ? "border-foreground/15 bg-foreground/[0.04] font-medium text-foreground"
                  : "border-border text-muted-foreground hover:border-foreground/20 hover:bg-muted hover:text-foreground",
                active && !pinned.has(genre) && "text-foreground",
              )}
            >
              <span
                aria-hidden="true"
                className="size-2 rounded-full transition-opacity duration-150"
                style={{ background: colorOf(genre), opacity: pinned.has(genre) ? 1 : 0.4 }}
              />
              {genre}
              {mean !== undefined && (
                <span className="ml-0.5 text-[11px] tabular-nums text-muted-foreground">
                  {roiLabel(mean)}
                </span>
              )}
            </button>
          );
        })}
        <span className="ml-auto hidden text-[11px] text-muted-foreground lg:inline">
          mean ROI across plotted years
        </span>
      </div>

      <div className="h-[280px] px-2 pb-2 pt-3 sm:h-[320px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 30, right: 16, bottom: 0, left: -6 }}>
            <CartesianGrid vertical={false} stroke="#ececef" strokeDasharray="2 4" />
            <XAxis
              dataKey="x"
              ticks={ticks}
              interval="preserveStartEnd"
              tick={{ fontSize: 11, fill: "#a1a1aa" }}
              axisLine={false}
              tickLine={false}
              tickMargin={8}
            />
            <YAxis
              tickFormatter={(value: number) => `${value}×`}
              tick={{ fontSize: 11, fill: "#a1a1aa" }}
              axisLine={false}
              tickLine={false}
              width={44}
            />
            <Tooltip
              content={<RoiTooltip isFocus={isActive} colorOf={colorOf} />}
              cursor={{ stroke: "#d4d4d8", strokeDasharray: "3 3" }}
            />
            {groups.map((genre) => {
              const active = isActive(genre);
              return (
                <Line
                  key={genre}
                  type="monotone"
                  dataKey={genre}
                  stroke={colorOf(genre)}
                  strokeWidth={active ? 2.5 : 1.5}
                  strokeOpacity={active ? 1 : 0.14}
                  dot={false}
                  activeDot={active ? { r: 3.5, strokeWidth: 0 } : false}
                  isAnimationActive={false}
                />
              );
            })}
            {peak && primary && (
              <ReferenceDot
                x={peak.year}
                y={peak.value}
                r={4}
                fill="#ffffff"
                stroke={colorOf(primary)}
                strokeWidth={2}
                label={{
                  value: `${roiLabel(peak.value)} peak · ${peak.year}`,
                  position: "top",
                  fill: "#71717a",
                  fontSize: 11,
                }}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="border-t px-6 py-3">
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          {focusNote ?? (
            <>
              {groups.length} genres in view · solid lines are focused, faint lines are context
            </>
          )}
        </p>
      </div>
    </section>
  );
}
