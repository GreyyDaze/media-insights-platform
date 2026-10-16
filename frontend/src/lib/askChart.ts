import { toRecords, type Row } from "@/api/transform";
import type { RowValue } from "@/api/types";

export type ChartKind = "line" | "bar" | "table" | "none";

export interface ChartPlan {
  kind: ChartKind;
  xKey: string;
  series: string[];
}

const TEMPORAL_RE = /(year|month|week|day|date|quarter|period|time)/i;

function isNumericColumn(rows: RowValue[][], index: number): boolean {
  let seenValue = false;
  for (const row of rows) {
    const value = row[index];
    if (value === null || value === undefined || value === "") continue;
    if (typeof value === "number") {
      seenValue = true;
    } else if (typeof value === "string" && Number.isFinite(Number(value))) {
      seenValue = true;
    } else {
      return false;
    }
  }
  return seenValue;
}

/**
 * Decide how to visualise an arbitrary result set:
 * - no rows            → `none`
 * - a category column + numeric columns → line (temporal x) or bar
 * - otherwise          → `table`
 */
export function planChart(columns: string[], rows: RowValue[][]): ChartPlan {
  if (columns.length === 0 || rows.length === 0) {
    return { kind: "none", xKey: "", series: [] };
  }

  const numericFlags = columns.map((_, index) => isNumericColumn(rows, index));
  // A temporal column (year/month/…) is always the x axis, even though it is
  // numeric; otherwise the x axis is the first non-numeric (category) column.
  const temporalIndex = columns.findIndex((column) => TEMPORAL_RE.test(column));
  const categoryIndex = temporalIndex >= 0 ? temporalIndex : numericFlags.findIndex((flag) => !flag);
  const numericIndexes = numericFlags
    .map((flag, index) => (flag ? index : -1))
    .filter((index) => index >= 0 && index !== categoryIndex);

  if (categoryIndex < 0 || numericIndexes.length === 0) {
    return { kind: "table", xKey: "", series: [] };
  }

  const xKey = columns[categoryIndex];
  const series = numericIndexes.slice(0, 2).map((index) => columns[index]);
  const kind: ChartKind = temporalIndex >= 0 ? "line" : "bar";
  return { kind, xKey, series };
}

export function toChartRows(columns: string[], rows: RowValue[][]): Row[] {
  return toRecords({ columns, rows, row_count: rows.length });
}
