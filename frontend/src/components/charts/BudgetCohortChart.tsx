import type { ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { asNumber, asString, toRecords } from "@/api/transform";
import type { DataSet } from "@/api/types";
import { budgetCohortInsight } from "@/lib/insights";
import { formatRoi } from "@/lib/format";
import { FOCUS_COLOR } from "@/lib/palette";
import { CHART_AXIS, CHART_GRID } from "@/lib/chartTheme";
import { ChartCard } from "../ChartCard";

interface BudgetCohortChartProps {
  dataset?: DataSet;
  isLoading?: boolean;
  error?: string | null;
}

const QUARTILE_LABELS = ["Smallest", "Q2", "Q3", "Biggest"];
const SOFT_FILL = "#c7c3f2";

interface CohortTooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: Array<{
    payload?: { titles?: string; avg_roi?: number };
    name?: string;
    value?: number | string;
  }>;
}

function CohortTooltip({ active, label, payload }: CohortTooltipProps) {
  const entry = payload?.[0]?.payload;
  if (!active || !entry) return null;
  return (
    <div className="min-w-[150px] rounded-xl border border-border/80 bg-popover px-3.5 py-3 shadow-[0_16px_40px_-16px_rgba(24,25,27,0.22)]">
      <p className="text-xs font-semibold text-foreground">{label}</p>
      <p className="mt-1.5 text-sm font-semibold tabular-nums text-primary">
        {formatRoi(Number(entry.avg_roi ?? 0))}
        <span className="ml-1 text-[11px] font-normal text-muted-foreground">median ROI</span>
      </p>
      {entry.titles ? (
        <p className="mt-1 text-[11px] text-muted-foreground">{entry.titles} titles</p>
      ) : null}
    </div>
  );
}

/** Average ROI by studio-budget quartile (bar chart), best cohort emphasised. */
export function BudgetCohortChart({
  dataset,
  isLoading = false,
  error = null,
}: BudgetCohortChartProps): ReactNode {
  const data = toRecords(dataset).map((record) => {
    const quartile = asNumber(record.budget_quartile);
    return {
      quartile: QUARTILE_LABELS[quartile - 1] ?? `Q${quartile}`,
      // Median is the typical return; the mean is outlier-driven.
      avg_roi: asNumber(record.median_roi ?? record.avg_roi),
      titles: asString(record.titles),
    };
  });
  const bestRoi = data.reduce((max, row) => Math.max(max, row.avg_roi), 0);

  return (
    <ChartCard
      title="Budget cohorts"
      subtitle="How the typical return changes with budget size"
      isLoading={isLoading}
      error={error}
      isEmpty={data.length === 0}
      insight={budgetCohortInsight(dataset)}
      askPrompt="Do lower-budget films earn a higher ROI?"
    >
      <div className="h-[300px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 20, right: 16, bottom: 0, left: -8 }}>
            <CartesianGrid strokeDasharray="1 5" {...CHART_GRID} />
            <XAxis
              dataKey="quartile"
              {...CHART_AXIS}
              tick={{ ...CHART_AXIS.tick, fontSize: 11 }}
              tickMargin={10}
            />
            <YAxis
              {...CHART_AXIS}
              width={44}
              tickFormatter={(value) => `${value}×`}
            />
            <Tooltip content={<CohortTooltip />} cursor={{ fill: "rgba(24,25,27,0.03)" }} />
            <Bar dataKey="avg_roi" radius={[6, 6, 0, 0]} maxBarSize={56}>
              <LabelList
                dataKey="avg_roi"
                position="top"
                formatter={(value: number) => formatRoi(value)}
                style={{ fontSize: 11, fill: "#777a80", fontVariantNumeric: "tabular-nums" }}
              />
              {data.map((row) => (
                <Cell
                  key={row.quartile}
                  fill={row.avg_roi === bestRoi ? FOCUS_COLOR : SOFT_FILL}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-4 text-[11px] text-muted-foreground">
        The strongest group is highlighted · hover a bar for details
      </p>
    </ChartCard>
  );
}
