/** Categorical series colours chosen to stay legible on white cards. */
export const PALETTE: readonly string[] = [
  "#2563EB", // blue
  "#0D9488", // teal
  "#7C3AED", // violet
  "#DB2777", // rose
  "#D97706", // amber
  "#16A34A", // green
  "#0891B2", // cyan
  "#64748B", // slate
];

export function colorFor(index: number): string {
  return PALETTE[index % PALETTE.length];
}
