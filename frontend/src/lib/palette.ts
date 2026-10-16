/** Categorical palette used across the charts. */
export const PALETTE: readonly string[] = [
  "#f97316",
  "#38bdf8",
  "#fbbf24",
  "#a855f7",
  "#34d399",
  "#f472b6",
  "#84cc16",
  "#60a5fa",
];

export function colorFor(index: number): string {
  return PALETTE[index % PALETTE.length];
}
