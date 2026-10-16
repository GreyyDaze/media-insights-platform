export const PALETTE: readonly string[] = [
  "#3B82F6",
  "#93C5FD",
  "#A3A3A3",
  "#2563EB",
  "#D4D4D4",
  "#737373",
  "#60A5FA",
  "#525252",
];

export function colorFor(index: number): string {
  return PALETTE[index % PALETTE.length];
}
