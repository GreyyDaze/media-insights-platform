import type { ReactNode } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { DataSet } from "@/api/types";
import { toRecords } from "@/api/transform";
import { colorFor } from "@/lib/palette";
import { formatYear } from "@/lib/dates";
import { genreRoiInsight } from "@/lib/insights";
import { pivotSeries } from "@/lib/series";
import { ChartCard } from "../ChartCard";

interface GenreROIChartProps {
  dataset?: DataSet;
  isLoading?: boolean;
  error?: string | null;
}

/** Top genres' median ROI by release year (line chart). */
export function GenreROIChart({
  dataset,
  isLoading = false,
  error = null,
}: GenreROIChartProps): ReactNode {
  const { data, groups } = pivotSeries(toRecords(dataset), {
    xKey: "release_year",
    groupKey: "genre",
    valueKey: "median_roi",
    maxGroups: 6,
  });

  return (
    <ChartCard
      title="Genre ROI over time"
      subtitle="Median ROI (revenue ÷ budget) for the top genres"
      isLoading={isLoading}
      error={error}
      isEmpty={data.length === 0}
      insight={genreRoiInsight(dataset)}
      askPrompt="Which genres have the best ROI over time?"
    >
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
          <XAxis dataKey="x" stroke="#A3A3A3" tick={{ fontSize: 12 }} tickFormatter={(value) => formatYear(Number(value))} />
          <YAxis stroke="#A3A3A3" tick={{ fontSize: 12 }} width={48} />
          <Tooltip
            contentStyle={{ background: "#171717", border: "1px solid rgba(255,255,255,0.08)" }}
            labelStyle={{ color: "#FAFAFA" }}
          />
          <Legend />
          {groups.map((group, index) => (
            <Line
              key={group}
              type="monotone"
              dataKey={group}
              stroke={colorFor(index)}
              strokeWidth={2}
              dot={false}
              connectNulls
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
