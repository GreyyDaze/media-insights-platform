import { asNumber, type Row } from "@/api/transform";

export type SortDirection = "asc" | "desc";

export interface SortState {
  key: string;
  direction: SortDirection;
}

function compare(a: Row, b: Row, key: string): number {
  const left = a[key];
  const right = b[key];
  if (left === null || left === undefined) return right === null || right === undefined ? 0 : 1;
  if (right === null || right === undefined) return -1;
  if (typeof left === "number" && typeof right === "number") return left - right;
  const numLeft = Number(left);
  const numRight = Number(right);
  if (Number.isFinite(numLeft) && Number.isFinite(numRight)) return numLeft - numRight;
  return String(left).localeCompare(String(right));
}

export function sortRecords(rows: Row[], sort: SortState | null): Row[] {
  if (!sort) return rows;
  const factor = sort.direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => factor * compare(a, b, sort.key));
}

/** Toggle direction when the same column is clicked; otherwise start ascending. */
export function nextSort(current: SortState | null, key: string): SortState {
  if (current && current.key === key) {
    return { key, direction: current.direction === "asc" ? "desc" : "asc" };
  }
  return { key, direction: "asc" };
}

export function totalPages(count: number, pageSize: number): number {
  return Math.max(1, Math.ceil(count / pageSize));
}

export function pageSlice<T>(items: T[], page: number, pageSize: number): T[] {
  const start = page * pageSize;
  return items.slice(start, start + pageSize);
}

/** Rank used to highlight the best value in a column. */
export function isNumericColumn(rows: Row[], key: string): boolean {
  return rows.length > 0 && rows.every((row) => Number.isFinite(asNumber(row[key])));
}
