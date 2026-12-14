import { useMemo, type ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { RowValue } from "@/api/types";
import { planChart, toChartRows } from "@/lib/askChart";
import { colorFor, FOCUS_COLOR } from "@/lib/palette";
import { formatCompact } from "@/lib/format";
import { CHART_AXIS, CHART_GRID, CHART_TOOLTIP } from "@/lib/chartTheme";
import { EmptyState } from "../States";

interface ResultChartProps {
  columns: string[];
  rows: RowValue[][];
}

/** Chooses a chart (or table) from the result's shape. */
export function ResultChart({ columns, rows }: ResultChartProps): ReactNode {
  const plan = useMemo(() => planChart(columns, rows), [columns, rows]);
  const data = useMemo(() => {
    const records = toChartRows(columns, rows);
    const key = plan.xKey;
    if (!key || records.length < 2) return records;
    // Chronological x (years/months/…) so the line always ends at the latest period.
    const numeric = records.every((record) => {
      const value = record[key];
      return value !== null && value !== undefined && Number.isFinite(Number(value));
    });
    if (!numeric) return records;
    return [...records].sort((a, b) => Number(a[key]) - Number(b[key]));
  }, [columns, rows, plan.xKey]);
  const seriesColor = (index: number): string =>
    plan.series.length === 1 ? FOCUS_COLOR : colorFor(index);

  if (plan.kind === "none")
    return <EmptyState label="The query returned no rows." hint="Try asking a different question." />;

  if (plan.kind === "table") {
    return (
      <div className="overflow-x-auto rounded-md border" data-testid="result-table">
        <table className="w-full caption-bottom text-xs">
          <thead>
            <tr className="border-b bg-muted/50">
              {columns.map((column) => (
                <th key={column} className="px-2.5 py-1.5 text-left font-medium">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex} className="border-b last:border-0">
                {row.map((value, cellIndex) => (
                  <td key={cellIndex} className="px-2.5 py-1.5">
                    {value === null ? "—" : String(value)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="result-chart" data-testid="result-chart" data-chart-kind={plan.kind}>
      <ResponsiveContainer width="100%" height={280}>
        {plan.kind === "line" ? (
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
            <CartesianGrid strokeDasharray="1 5" {...CHART_GRID} />
            <XAxis dataKey={plan.xKey} {...CHART_AXIS} />
            <YAxis {...CHART_AXIS} width={48} tickFormatter={(value) => formatCompact(Number(value))} />
            <Tooltip {...CHART_TOOLTIP} />
            {plan.series.map((key, index) => (
              <Line
                key={key}
                type="monotone"
                dataKey={key}
                stroke={seriesColor(index)}
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        ) : (
          <BarChart data={data} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
            <CartesianGrid strokeDasharray="1 5" {...CHART_GRID} />
            <XAxis dataKey={plan.xKey} {...CHART_AXIS} />
            <YAxis {...CHART_AXIS} width={48} tickFormatter={(value) => formatCompact(Number(value))} />
            <Tooltip {...CHART_TOOLTIP} />
            {plan.series.map((key, index) => (
              <Bar
                key={key}
                dataKey={key}
                fill={seriesColor(index)}
                radius={[4, 4, 0, 0]}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
