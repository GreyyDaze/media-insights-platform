import type { ReactNode } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { toRecords } from "@/api/transform";
import type { DataSet } from "@/api/types";
import { colorFor } from "@/lib/palette";
import { formatYear } from "@/lib/dates";
import { marketShareInsight } from "@/lib/insights";
import { formatCompact, formatPercent } from "@/lib/format";
import { pivotSeries } from "@/lib/series";
import { CHART_AXIS, CHART_GRID, CHART_LEGEND, CHART_TOOLTIP } from "@/lib/chartTheme";
import { ChartCard } from "../ChartCard";

interface MarketShareChartProps {
  dataset?: DataSet;
  isLoading?: boolean;
  error?: string | null;
}

/** Each genre's share of releases per year (stacked area chart). */
export function MarketShareChart({
  dataset,
  isLoading = false,
  error = null,
}: MarketShareChartProps): ReactNode {
  const { data, groups } = pivotSeries(toRecords(dataset), {
    xKey: "year",
    groupKey: "genre",
    valueKey: "market_share_pct",
    maxGroups: 6,
  });

  return (
    <ChartCard
      title="Market share"
      subtitle="Share of releases by genre, per year"
      isLoading={isLoading}
      error={error}
      isEmpty={data.length === 0}
      insight={marketShareInsight(dataset)}
      askPrompt="How does genre market share change over time?"
    >
      <ResponsiveContainer width="100%" height={300}>
        <AreaChart data={data} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" {...CHART_GRID} />
          <XAxis dataKey="x" {...CHART_AXIS} tickFormatter={(value) => formatYear(Number(value))} />
          <YAxis {...CHART_AXIS} width={48} tickFormatter={(value) => formatCompact(Number(value))} />
          <Tooltip
            {...CHART_TOOLTIP}
            formatter={(value) => formatPercent(Number(value ?? 0), 1)}
          />
          <Legend {...CHART_LEGEND} />
          {groups.map((group, index) => (
            <Area
              key={group}
              type="monotone"
              dataKey={group}
              stackId="1"
              stroke={colorFor(index)}
              fill={colorFor(index)}
              fillOpacity={0.35}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
