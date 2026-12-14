const compact = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1,
});

const integer = new Intl.NumberFormat("en");

export function formatCompact(value: number): string {
  return compact.format(value);
}

export function formatCurrencyCompact(value: number): string {
  return `$${compact.format(value)}`;
}

export function formatInt(value: number): string {
  return integer.format(Math.round(value));
}

export function formatDecimal(value: number, digits = 2): string {
  return value.toFixed(digits);
}

export function formatPercent(value: number, digits = 1): string {
  return `${value.toFixed(digits)}%`;
}

/** ROI ratio: two decimals under 100, otherwise a grouped integer (5,572×). */
export function formatRoi(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return "—";
  if (Math.abs(value) >= 100) return `${formatInt(value)}×`;
  return `${value.toFixed(digits)}×`;
}
