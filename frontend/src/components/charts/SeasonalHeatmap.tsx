import type { ReactNode } from "react";

import { asNumber, toRecords } from "@/api/transform";
import type { DataSet } from "@/api/types";
import { formatDecimal } from "@/lib/format";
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
  return `hsl(221 83% ${(18 + ratio * 26).toFixed(0)}%)`;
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
      <div className="heatmap" role="list" aria-label="Average ROI by month">
        {values.map((value, index) => {
          const month = monthLabel(index + 1);
          return (
            <div
              key={month}
              role="listitem"
              className="heatmap__cell"
              style={{ background: heatColor(value, min, max) }}
              title={`${month}: avg ROI ${formatDecimal(value)}`}
            >
              <span className="heatmap__month">{month}</span>
              <span className="heatmap__value">{formatDecimal(value, 1)}</span>
            </div>
          );
        })}
      </div>
      <p className="heatmap__legend">
        Softer = lower ROI · Brighter = higher ROI ({formatDecimal(min, 1)}–
        {formatDecimal(max, 1)}×)
      </p>
    </ChartCard>
  );
}
