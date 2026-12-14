import { format } from "date-fns";

/** Date formatting via date-fns (locale-aware, no hand-rolled tables). */

/** Short month name for a 1-based month number (1 → "Jan", 13 → "Jan"). */
export function monthLabel(month: number): string {
  const index = ((Math.round(month) - 1) % 12 + 12) % 12;
  return format(new Date(2000, index, 1), "MMM");
}

 /** Sparse year ticks for long time axes: keep multiples of `step` plus the ends. */
export function sparseYearTicks(years: number[], step: number): number[] | undefined {
  if (years.length === 0) return undefined;
  const span = years[years.length - 1] - years[0];
  if (span <= 12) return undefined;
  return years.filter((year, index) => year % step === 0 || index === 0 || index === years.length - 1);
}

/** A calendar year with no thousands separator (2000 → "2000", not "2,000"). */
export function formatYear(value: number): string {
  // Do not go through Date: JS maps years 0-99 to 1900-1999.
  return String(Math.round(value));
}
