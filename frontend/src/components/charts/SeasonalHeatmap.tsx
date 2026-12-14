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

/** Release-seasonality grid: median ROI per month, shaded by indigo intensity. */
export function SeasonalHeatmap({
  dataset,
  isLoading = false,
  error = null,
}: SeasonalHeatmapProps): ReactNode {
  // Prefer the median: the mean is dominated by micro-budget outliers and can
  // invert the month ranking. Missing months stay missing (never 0).
  const byMonth = new Map<number, number>();
  for (const record of toRecords(dataset)) {
    const raw = record.median_roi ?? record.avg_roi;
    if (raw === null || raw === undefined) continue;
    byMonth.set(asNumber(record.month), asNumber(raw));
  }
  const values = Array.from({ length: MONTH_COUNT }, (_, index) => byMonth.get(index + 1));
  const present = values.filter((value): value is number => value !== undefined);
  const min = present.length > 0 ? Math.min(...present) : 0;
  const max = present.length > 0 ? Math.max(...present) : 0;
  const hasSpread = max > min;
  const bestIndex = hasSpread ? values.indexOf(max) : -1;
  const worstIndex = hasSpread ? values.indexOf(min) : -1;

  return (
    <ChartCard
      title="Seasonality"
      subtitle="Median ROI by release month"
      isLoading={isLoading}
      error={error}
      isEmpty={present.length === 0}
      insight={seasonalInsight(dataset)}
      askPrompt="What is the revenue seasonality by month?"
    >
      <div
        className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-12"
        role="list"
        aria-label="Median ROI by month"
      >
        {values.map((value, index) => {
          const month = monthLabel(index + 1);
          const hasData = value !== undefined;
          const alpha = hasData ? heatAlpha(value, min, max) : 0;
          const strong = alpha > 0.55;
          const isBest = index === bestIndex;
          const isWorst = index === worstIndex;
          return (
            <div
              key={month}
              role="listitem"
              aria-label={
                hasData ? `${month}: median ROI ${formatRoi(value, 1)}` : `${month}: no data`
              }
              title={
                hasData ? `${month}: median ROI ${formatRoi(value, 1)}` : `${month}: no data`
              }
              className={`flex flex-col justify-between gap-3 rounded-lg px-3 py-3.5 transition-transform duration-200 hover:-translate-y-px ${
                isBest ? "ring-2 ring-primary/40" : ""
              }`}
              style={{
                background: hasData
                  ? `rgba(81, 70, 229, ${alpha.toFixed(3)})`
                  : "rgba(120, 120, 120, 0.06)",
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
                  {hasData ? formatRoi(value, 1) : "–"}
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
