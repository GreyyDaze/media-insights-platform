import type { DataSet, RowValue } from "./types";

/** A row mapped to an object keyed by column name. */
export type Row = Record<string, RowValue>;

/** Convert a column/rows payload into an array of objects for charting. */
export function toRecords(dataset: DataSet | undefined): Row[] {
  if (!dataset) return [];
  return dataset.rows.map((row) => {
    const record: Row = {};
    dataset.columns.forEach((column, index) => {
      // Keep null as null: charts must be able to tell "missing" from a real 0.
      record[column] = row[index] ?? null;
    });
    return record;
  });
}

export function asNumber(value: RowValue | undefined): number {
  if (value === null || value === undefined) return 0;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function asString(value: RowValue | undefined): string {
  return value === null || value === undefined ? "" : String(value);
}
