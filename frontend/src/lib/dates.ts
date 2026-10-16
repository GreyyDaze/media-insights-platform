import { format, isValid, parse } from "date-fns";

/** Date formatting/validation via date-fns (locale-aware, no hand-rolled tables). */

/** Short month name for a 1-based month number (1 → "Jan", 13 → "Jan"). */
export function monthLabel(month: number): string {
  const index = ((Math.round(month) - 1) % 12 + 12) % 12;
  return format(new Date(2000, index, 1), "MMM");
}

/** A calendar year with no thousands separator (2000 → "2000", not "2,000"). */
export function formatYear(value: number): string {
  return format(new Date(Math.round(value), 0, 1), "yyyy");
}

/** Parse a strict four-digit year, or `null` when it is not a valid one. */
export function parseYear(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d{4}$/.test(trimmed)) return null;
  const parsed = parse(trimmed, "yyyy", new Date());
  return isValid(parsed) ? parsed.getFullYear() : null;
}
