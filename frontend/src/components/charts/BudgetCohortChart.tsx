import type { ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { asNumber, asString, toRecords } from "@/api/transform";
import type { DataSet } from "@/api/types";
import { colorFor } from "@/lib/palette";
import { budgetCohortInsight } from "@/lib/insights";
import { formatCompact, formatRoi } from "@/lib/format";
import { CHART_AXIS, CHART_GRID, CHART_TOOLTIP } from "@/lib/chartTheme";
import { ChartCard } from "../ChartCard";

interface BudgetCohortChartProps {
  dataset?: DataSet;
  isLoading?: boolean;
  error?: string | null;
}

const QUARTILE_LABELS = ["Q1 · Lowest", "Q2", "Q3", "Q4 · Highest"];

/** Average ROI by studio-budget quartile (bar chart). */
export function BudgetCohortChart({
  dataset,
  isLoading = false,
  error = null,
}: BudgetCohortChartProps): ReactNode {
  const data = toRecords(dataset).map((record) => {
    const quartile = asNumber(record.budget_quartile);
    return {
      quartile: QUARTILE_LABELS[quartile - 1] ?? `Q${quartile}`,
      avg_roi: asNumber(record.avg_roi),
      titles: asString(record.titles),
    };
  });

  return (
    <ChartCard
      title="Budget cohorts"
      subtitle="Average ROI by budget quartile"
      isLoading={isLoading}
      error={error}
      isEmpty={data.length === 0}
      insight={budgetCohortInsight(dataset)}
      askPrompt="Do lower-budget films earn a higher ROI?"
    >
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={data} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" {...CHART_GRID} />
          <XAxis dataKey="quartile" {...CHART_AXIS} tick={{ ...CHART_AXIS.tick, fontSize: 11 }} />
          <YAxis {...CHART_AXIS} width={52} tickFormatter={(value) => formatCompact(Number(value))} />
          <Tooltip
            {...CHART_TOOLTIP}
            formatter={(value) => formatRoi(Number(value ?? 0))}
          />
          <Bar dataKey="avg_roi" radius={[4, 4, 0, 0]}>
            {data.map((entry, index) => (
              <Cell key={entry.quartile} fill={colorFor(index)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
