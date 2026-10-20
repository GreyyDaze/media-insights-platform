import type { ReactNode } from "react";

import { asNumber, toRecords } from "@/api/transform";
import type { DataSet } from "@/api/types";
import { formatRoi } from "@/lib/format";
import { monthLabel } from "@/lib/dates";
import { seasonalInsight } from "@/lib/insights";
import { ChartCard } from "../ChartCard";

interface SeasonalHeatmapProps {
  dataset?: DataSet;
  isLoading?: boolean;
  error?: string | null;
}

const MONTH_COUNT = 12;

function heatColor(value: number, min: number, max: number): string {
  const ratio = max === min ? 0.5 : (value - min) / (max - min);
  return `hsl(221 83% ${(96 - ratio * 34).toFixed(0)}%)`;
}

function heatRatio(value: number, min: number, max: number): number {
  return max === min ? 0.5 : (value - min) / (max - min);
}

/** Release-seasonality grid: average ROI per month, shaded by intensity. */
export function SeasonalHeatmap({
  dataset,
  isLoading = false,
  error = null,
}: SeasonalHeatmapProps): ReactNode {
  const byMonth = new Map<number, number>();
  for (const record of toRecords(dataset)) {
    byMonth.set(asNumber(record.month), asNumber(record.avg_roi));
  }
  const values = Array.from({ length: MONTH_COUNT }, (_, index) => byMonth.get(index + 1) ?? 0);
  const min = Math.min(...values);
  const max = Math.max(...values);

  return (
    <ChartCard
      title="Seasonality"
      subtitle="Average ROI by release month"
      isLoading={isLoading}
      error={error}
      isEmpty={values.every((value) => value === 0)}
      insight={seasonalInsight(dataset)}
      askPrompt="What is the revenue seasonality by month?"
    >
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6" role="list" aria-label="Average ROI by month">
        {values.map((value, index) => {
          const month = monthLabel(index + 1);
          const ratio = heatRatio(value, min, max);
          return (
            <div
              key={month}
              role="listitem"
              className="flex flex-col gap-1 rounded-lg border p-3"
              style={{ background: heatColor(value, min, max), borderColor: "transparent" }}
              title={`${month}: avg ROI ${formatRoi(value, 1)}`}
            >
              <span className={ratio > 0.55 ? "text-xs text-blue-50" : "text-xs text-blue-950/70"}>
                {month}
              </span>
              <span
                className={`text-sm font-semibold tabular-nums ${ratio > 0.55 ? "text-white" : "text-blue-950"}`}
              >
                {formatRoi(value, 1)}
              </span>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        Softer = lower ROI · Brighter = higher ROI ({formatRoi(min, 1)}–
        {formatRoi(max, 1)})
      </p>
    </ChartCard>
  );
}
