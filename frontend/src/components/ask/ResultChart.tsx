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
import { colorFor } from "@/lib/palette";
import { EmptyState } from "../States";

interface ResultChartProps {
  columns: string[];
  rows: RowValue[][];
}

/** Chooses a chart (or table) from the result's shape. */
export function ResultChart({ columns, rows }: ResultChartProps): ReactNode {
  const plan = useMemo(() => planChart(columns, rows), [columns, rows]);
  const data = useMemo(() => toChartRows(columns, rows), [columns, rows]);

  if (plan.kind === "none") return <EmptyState label="The query returned no rows." />;

  if (plan.kind === "table") {
    return (
      <div className="result-table" data-testid="result-table">
        <table>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column}>{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((value, cellIndex) => (
                  <td key={cellIndex}>{value === null ? "—" : String(value)}</td>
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
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
            <XAxis dataKey={plan.xKey} stroke="#A3A3A3" tick={{ fontSize: 12 }} />
            <YAxis stroke="#A3A3A3" tick={{ fontSize: 12 }} width={48} />
            <Tooltip contentStyle={{ background: "#171717", border: "1px solid rgba(255,255,255,0.08)" }} />
            {plan.series.map((key, index) => (
              <Line
                key={key}
                type="monotone"
                dataKey={key}
                stroke={colorFor(index)}
                strokeWidth={2}
                dot={false}
              />
            ))}
          </LineChart>
        ) : (
          <BarChart data={data} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
            <XAxis dataKey={plan.xKey} stroke="#A3A3A3" tick={{ fontSize: 12 }} />
            <YAxis stroke="#A3A3A3" tick={{ fontSize: 12 }} width={48} />
            <Tooltip contentStyle={{ background: "#171717", border: "1px solid rgba(255,255,255,0.08)" }} />
            {plan.series.map((key, index) => (
              <Bar key={key} dataKey={key} fill={colorFor(index)} radius={[4, 4, 0, 0]} />
            ))}
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
