const compact = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1,
});

export function formatCompact(value: number): string {
  return compact.format(value);
}

export function formatCurrencyCompact(value: number): string {
  return `$${compact.format(value)}`;
}

export function formatInt(value: number): string {
  return new Intl.NumberFormat("en").format(Math.round(value));
}

export function formatDecimal(value: number, digits = 2): string {
  return value.toFixed(digits);
}

export function formatPercent(value: number, digits = 1): string {
  return `${value.toFixed(digits)}%`;
}
