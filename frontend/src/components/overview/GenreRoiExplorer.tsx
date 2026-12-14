import { useEffect, useMemo, useState } from "react";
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
import { convergenceInsight, genreFocusNote, genreRoiInsight, groupedMean } from "@/lib/insights";
import { formatRoi } from "@/lib/format";
import { colorFor, FOCUS_COLOR } from "@/lib/palette";
import { pivotSeries } from "@/lib/series";
import { sparseYearTicks } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { ChartCard } from "../ChartCard";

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
    <div className="min-w-[168px] rounded-xl border border-border/80 bg-popover px-3.5 py-3 shadow-[0_16px_40px_-16px_rgba(24,25,27,0.22)]">
      <p className="mb-2 border-b border-border/70 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] tabular-nums text-muted-foreground">
        {label}
      </p>
      <ul className="space-y-1">
        {rows.map((entry) => {
          const genre = entry.name ?? "";
          const focused = isFocus(genre);
          return (
            <li
              key={genre}
              className={cn(
                "flex items-center justify-between gap-5 text-xs",
                focused ? "font-semibold text-foreground" : "text-muted-foreground",
              )}
            >
              <span className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-2 rounded-full"
                  style={{ background: colorOf(genre), opacity: focused ? 1 : 0.4 }}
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

/**
 * The overview's hero chart: all six genre series drawn as context, with the
 * leading genre focused in indigo. Chips pin/unpin series for comparison;
 * pinning or hovering surfaces the genre's peak on the plot.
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

  const activePinned = groups.filter((group) => pinned.has(group));
  const primary = hovered ?? activePinned[0] ?? null;
  const isActive = (genre: string) => pinned.has(genre) || hovered === genre;

  /** Focused series draw in indigo; other pinned keep their hue; ghosts fade. */
  const colorOf = (genre: string): string => {
    if (genre === primary) return FOCUS_COLOR;
    const pinnedIndex = activePinned.indexOf(genre);
    return pinnedIndex > 0 ? colorFor(pinnedIndex) : colorFor(groups.indexOf(genre));
  };

  const means = useMemo(
    () =>
      Object.fromEntries(
        groupedMean(
          records.filter((row) => asNumber(row.median_roi) > 0),
          "genre",
          "median_roi",
        ).map(({ name, mean }) => [name, mean]),
      ),
    [records],
  );
  const insight = useMemo(() => genreRoiInsight(dataset), [dataset]);
  const convergence = useMemo(() => convergenceInsight(dataset), [dataset]);
  const focusNote = useMemo(
    () => (primary ? genreFocusNote(dataset, primary) : null),
    [dataset, primary],
  );
  const peak = useMemo(() => (primary ? peakOf(records, primary) : null), [records, primary]);
  const ticks = useMemo(
    () => sparseYearTicks(data.map((row) => Number(row.x)), 5),
    [data],
  );
  const headerInsight = [insight, convergence].filter(Boolean).join(" ") || null;

  return (
    <ChartCard
      title="Genre ROI over time"
      subtitle="Return by year across the leading genres — select a genre to focus it"
      isLoading={isLoading}
      error={error}
      isEmpty={data.length === 0}
      insight={headerInsight}
      askPrompt={ASK_QUESTION}
    >
      <div
        className="flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="Focus genres"
      >
        {groups.map((genre) => {
          const pressed = pinned.has(genre);
          const mean = means[genre];
          return (
            <button
              key={genre}
              type="button"
              aria-pressed={pressed}
              onMouseEnter={() => setHovered(genre)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(genre)}
              onBlur={() => setHovered(null)}
              onClick={() => toggle(genre)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors duration-200",
                pressed
                  ? "border-transparent bg-secondary font-medium text-foreground"
                  : "border-border/80 bg-transparent text-muted-foreground hover:border-foreground/20 hover:bg-accent hover:text-foreground",
              )}
            >
              <span
                aria-hidden="true"
                className="size-2 rounded-full transition-opacity duration-200"
                style={{
                  background: pressed ? colorOf(genre) : colorFor(groups.indexOf(genre)),
                  opacity: pressed ? 1 : 0.45,
                }}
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
          average return by year
        </span>
      </div>

      <div className="mt-3 h-[280px] sm:h-[320px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 32, right: 20, bottom: 0, left: -2 }}>
            <CartesianGrid vertical={false} stroke="#efefec" strokeDasharray="1 5" />
            <XAxis
              dataKey="x"
              ticks={ticks}
              interval="preserveStartEnd"
              tick={{ fontSize: 11, fill: "#9a9a94" }}
              axisLine={false}
              tickLine={false}
              tickMargin={10}
            />
            <YAxis
              tickFormatter={(value: number) => `${value}×`}
              tick={{ fontSize: 11, fill: "#9a9a94" }}
              axisLine={false}
              tickLine={false}
              width={44}
            />
            <Tooltip
              content={<RoiTooltip isFocus={isActive} colorOf={colorOf} />}
              cursor={{ stroke: "#d8d8d3", strokeDasharray: "3 3" }}
            />
            {groups.map((genre) => {
              const active = isActive(genre);
              return (
                <Line
                  key={genre}
                  type="monotone"
                  dataKey={genre}
                  stroke={colorOf(genre)}
                  strokeWidth={active ? 2.5 : 1.25}
                  strokeOpacity={active ? 1 : 0.12}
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
                r={4.5}
                fill="#ffffff"
                stroke={FOCUS_COLOR}
                strokeWidth={2}
                label={{
                  value: `${roiLabel(peak.value)} peak · ${peak.year}`,
                  position: "top",
                  fill: "#777a80",
                  fontSize: 11,
                }}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-3 border-t border-border/70 pt-3.5">
        <p className="text-xs leading-relaxed text-muted-foreground">
          {focusNote ?? (
            <>{groups.length} genres in view · solid = selected, faded = others</>
          )}
        </p>
      </div>
    </ChartCard>
  );
}
