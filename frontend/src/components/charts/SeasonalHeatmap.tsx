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

function heatAlpha(value: number, min: number, max: number): number {
  const ratio = max === min ? 0.5 : (value - min) / (max - min);
  return 0.06 + ratio * 0.84;
}

/** Release-seasonality grid: average ROI per month, shaded by indigo intensity. */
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
  const bestIndex = values.indexOf(max);
  const worstIndex = values.indexOf(min);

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
      <div
        className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-12"
        role="list"
        aria-label="Average ROI by month"
      >
        {values.map((value, index) => {
          const month = monthLabel(index + 1);
          const alpha = heatAlpha(value, min, max);
          const strong = alpha > 0.55;
          const isBest = index === bestIndex;
          const isWorst = index === worstIndex;
          return (
            <div
              key={month}
              role="listitem"
              aria-label={`${month}: average ROI ${formatRoi(value, 1)}`}
              title={`${month}: avg ROI ${formatRoi(value, 1)}`}
              className={`flex flex-col justify-between gap-3 rounded-lg px-3 py-3.5 transition-transform duration-200 hover:-translate-y-px ${
                isBest ? "ring-2 ring-primary/40" : ""
              }`}
              style={{
                background: `rgba(81, 70, 229, ${alpha.toFixed(3)})`,
              }}
            >
              <span
                className={`text-[10px] font-semibold uppercase tracking-[0.12em] ${
                  strong ? "text-white/80" : "text-muted-foreground"
                }`}
              >
                {month}
              </span>
              <span>
                <span
                  className={`block text-sm font-semibold tabular-nums ${
                    strong ? "text-white" : "text-foreground"
                  }`}
                >
                  {formatRoi(value, 1)}
                </span>
                {isBest || isWorst ? (
                  <span
                    className={`mt-0.5 block text-[10px] font-medium ${
                      strong ? "text-white/70" : "text-muted-foreground"
                    }`}
                  >
                    {isBest ? "strongest" : "weakest"}
                  </span>
                ) : null}
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
        <span>{formatRoi(min, 1)}</span>
        <span
          aria-hidden="true"
          className="h-1.5 w-28 rounded-full"
          style={{
            background:
              "linear-gradient(90deg, rgba(81,70,229,0.06), rgba(81,70,229,0.9))",
          }}
        />
        <span>{formatRoi(max, 1)}</span>
        <span className="ml-2">darker shade = higher return</span>
      </div>
    </ChartCard>
  );
}
