import type { ReactNode } from "react";

import { asNumber, toRecords } from "@/api/transform";
import type { DataSet } from "@/api/types";
import { formatDecimal } from "@/lib/format";
import { ChartCard } from "../ChartCard";

interface SeasonalHeatmapProps {
  dataset?: DataSet;
  isLoading?: boolean;
  error?: string | null;
}

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function heatColor(value: number, min: number, max: number): string {
  const ratio = max === min ? 0.5 : (value - min) / (max - min);
  const hue = 210 - ratio * 180;
  return `hsl(${hue.toFixed(0)} 70% ${(42 + ratio * 12).toFixed(0)}%)`;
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
  const values = MONTHS.map((_, index) => byMonth.get(index + 1) ?? 0);
  const min = Math.min(...values);
  const max = Math.max(...values);

  return (
    <ChartCard
      title="Seasonality"
      subtitle="Average ROI by release month"
      isLoading={isLoading}
      error={error}
      isEmpty={values.every((value) => value === 0)}
    >
      <div className="heatmap" role="list" aria-label="Average ROI by month">
        {MONTHS.map((month, index) => {
          const value = values[index];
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
