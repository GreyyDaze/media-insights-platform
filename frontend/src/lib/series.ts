import { asNumber, asString, type Row } from "@/api/transform";

export interface SeriesData {
  /** Rows shaped for Recharts, e.g. `{ x: 1995, Action: 3.2, Drama: 1.8 }`. */
  data: Array<Record<string, string | number>>;
  /** Selected group names, ordered by overall magnitude (largest first). */
  groups: string[];
}

interface PivotOptions {
  xKey: string;
  groupKey: string;
  valueKey: string;
  maxGroups?: number;
  xIsNumeric?: boolean;
}

/**
 * Pivot long-form records into one row per X value with a column per group.
 * Only the `maxGroups` highest-valued groups are kept so charts stay readable.
 */
export function pivotSeries(records: Row[], options: PivotOptions): SeriesData {
  const { xKey, groupKey, valueKey, maxGroups = 6, xIsNumeric = true } = options;
  if (records.length === 0) return { data: [], groups: [] };

  const totals = new Map<string, number>();
  for (const record of records) {
    const group = asString(record[groupKey]);
    totals.set(group, (totals.get(group) ?? 0) + Math.abs(asNumber(record[valueKey])));
  }
  const groups = [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxGroups)
    .map(([group]) => group);

  const byX = new Map<string | number, Record<string, string | number>>();
  for (const record of records) {
    const group = asString(record[groupKey]);
    if (!groups.includes(group)) continue;
    const rawX = record[xKey];
    const x = xIsNumeric ? asNumber(rawX) : asString(rawX);
    const row = byX.get(x) ?? { x };
    row[group] = asNumber(record[valueKey]);
    byX.set(x, row);
  }

  const data = [...byX.values()].sort((a, b) =>
    xIsNumeric ? Number(a.x) - Number(b.x) : String(a.x).localeCompare(String(b.x)),
  );
  return { data, groups };
}
