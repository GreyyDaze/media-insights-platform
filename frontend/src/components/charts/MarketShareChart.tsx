import type { ReactNode } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { toRecords, asNumber } from "@/api/transform";
import type { DataSet } from "@/api/types";
import { colorFor } from "@/lib/palette";
import { sparseYearTicks, formatYear } from "@/lib/dates";
import { marketShareInsight } from "@/lib/insights";
import { formatPercent } from "@/lib/format";
import { pivotSeries } from "@/lib/series";
import { CHART_AXIS, CHART_GRID } from "@/lib/chartTheme";
import { ChartCard } from "../ChartCard";

interface MarketShareChartProps {
  dataset?: DataSet;
  isLoading?: boolean;
  error?: string | null;
}

interface TooltipPayloadEntry {
  name?: string;
  value?: number | string;
  color?: string;
}

function ShareTooltip({
  active,
  label,
  payload,
}: {
  active?: boolean;
  label?: string | number;
  payload?: TooltipPayloadEntry[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const rows = [...payload]
    .filter((entry) => entry.name !== undefined && typeof entry.value === "number" && entry.value > 0)
    .sort((a, b) => Number(b.value) - Number(a.value));
  if (rows.length === 0) return null;

  return (
    <div className="min-w-[168px] rounded-xl border border-border/80 bg-popover px-3.5 py-3 shadow-[0_16px_40px_-16px_rgba(24,25,27,0.22)]">
      <p className="mb-2 border-b border-border/70 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] tabular-nums text-muted-foreground">
        {label}
      </p>
      <ul className="space-y-1">
        {rows.map((entry) => (
          <li
            key={entry.name}
            className="flex items-center justify-between gap-5 text-xs text-muted-foreground"
          >
            <span className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="size-2 rounded-full"
                style={{ background: entry.color }}
              />
              {entry.name}
            </span>
            <span className="font-medium tabular-nums text-foreground">
              {formatPercent(Number(entry.value), 1)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Each genre's share of the year's genre tags (stacked area chart). */export function MarketShareChart({
  dataset,
  isLoading = false,
  error = null,
}: MarketShareChartProps): ReactNode {
  const records = toRecords(dataset);
  const { data: pivot, groups } = pivotSeries(records, {
    xKey: "year",
    groupKey: "genre",
    valueKey: "market_share_pct",
    maxGroups: 6,
  });

  // The stack must sum to 100: add the remainder as "Other genres" instead of
  // silently dropping every genre outside the top six.
  const totals = new Map<number, number>();
  for (const record of records) {
    const year = asNumber(record.year);
    totals.set(year, (totals.get(year) ?? 0) + asNumber(record.market_share_pct));
  }
  const data: Array<Record<string, string | number>> = pivot.map((row) => {
    const kept = groups.reduce(
      (sum, group) => sum + (typeof row[group] === "number" ? (row[group] as number) : 0),
      0,
    );
    const total = totals.get(Number(row.x)) ?? 100;
    return { ...row, "Other genres": Math.max(0, Math.round((total - kept) * 100) / 100) };
  });

  const years = data.map((row) => Number(row.x));
  const ticks = sparseYearTicks(years, 10);

  return (
    <ChartCard
      title="Genre mix"
      subtitle="Each genre's share of the year's genre tags"
      isLoading={isLoading}
      error={error}
      isEmpty={data.length === 0}
      insight={marketShareInsight(dataset)}
      askPrompt="How does genre market share change over time?"
    >
      <div className="h-[300px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -8 }}>
            <CartesianGrid strokeDasharray="1 5" {...CHART_GRID} />
            <XAxis
              dataKey="x"
              {...CHART_AXIS}
              ticks={ticks}
              interval="preserveStartEnd"
              tickMargin={10}
              tickFormatter={(value) => formatYear(Number(value))}
            />
            <YAxis
              {...CHART_AXIS}
              width={44}
              tickFormatter={(value) => `${value}%`}
            />
            <Tooltip content={<ShareTooltip />} />
            {groups.map((group, index) => (
              <Area
                key={group}
                type="monotone"
                dataKey={group}
                stackId="1"
                stroke={colorFor(index)}
                strokeWidth={1.25}
                fill={colorFor(index)}
                fillOpacity={0.55}
                isAnimationActive={false}
              />
            ))}
            <Area
              type="monotone"
              dataKey="Other genres"
              stackId="1"
              stroke="#b8b8b2"
              strokeWidth={1}
              fill="#d9d9d4"
              fillOpacity={0.5}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5">
        {groups.map((group, index) => (
          <li
            key={group}
            className="flex items-center gap-1.5 text-[11px] text-muted-foreground"
          >
            <span
              aria-hidden="true"
              className="size-2 rounded-full"
              style={{ background: colorFor(index) }}
            />
            {group}
          </li>
        ))}
        <li className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span aria-hidden="true" className="size-2 rounded-full bg-[#d9d9d4]" />
          Other genres
        </li>
      </ul>
    </ChartCard>
  );
}
