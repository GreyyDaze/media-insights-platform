/** Standard-library (Intl) date/number formatting — no hand-rolled month tables. */

const MONTH_SHORT = new Intl.DateTimeFormat("en", { month: "short" });
const YEAR = new Intl.NumberFormat("en", { useGrouping: false });

/** Short English month name for a 1-based month number (1 → "Jan", 13 → "Jan"). */
export function monthLabel(month: number): string {
  const index = ((Math.round(month) - 1) % 12 + 12) % 12;
  return MONTH_SHORT.format(new Date(2000, index, 1));
}

/** A calendar year with no thousands separator (2000 → "2000", not "2,000"). */
export function formatYear(value: number): string {
  return YEAR.format(Math.round(value));
}
