/** Categorical palette used across the charts. */
export const PALETTE: readonly string[] = [
  "#4f8cff",
  "#22c1a4",
  "#f5a524",
  "#f2545b",
  "#a855f7",
  "#38bdf8",
  "#84cc16",
  "#ec4899",
];

export function colorFor(index: number): string {
  return PALETTE[index % PALETTE.length];
}
