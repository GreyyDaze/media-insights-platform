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
import { pivotSeries } from "@/lib/series";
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
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
          <XAxis dataKey="x" stroke="#A3A3A3" tick={{ fontSize: 12 }} tickFormatter={(value) => formatYear(Number(value))} />
          <YAxis stroke="#A3A3A3" tick={{ fontSize: 12 }} width={48} />
          <Tooltip
            contentStyle={{ background: "#171717", border: "1px solid rgba(255,255,255,0.08)" }}
            labelStyle={{ color: "#FAFAFA" }}
          />
          <Legend />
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
