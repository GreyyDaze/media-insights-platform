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
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
          <XAxis dataKey="quartile" stroke="#A3A3A3" tick={{ fontSize: 12 }} />
          <YAxis stroke="#A3A3A3" tick={{ fontSize: 12 }} width={48} />
          <Tooltip
            contentStyle={{ background: "#171717", border: "1px solid rgba(255,255,255,0.08)" }}
            labelStyle={{ color: "#FAFAFA" }}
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
