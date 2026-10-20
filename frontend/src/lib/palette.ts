/**
 * Categorical series colours for the editorial palette: deep, ink-like hues
 * that read as distinct on warm-white surfaces without competing with the
 * indigo interaction accent (which always marks the focused series).
 */
export const PALETTE: readonly string[] = [
  "#0F766E", // teal-700
  "#B45309", // amber-700
  "#BE185D", // pink-700
  "#3F6212", // lime-800
  "#0369A1", // sky-700
  "#57534E", // stone-600
  "#7C2D12", // orange-800
  "#1D4ED8", // blue-700
];

/** The interaction accent: the focused genre is always drawn in indigo. */
export const FOCUS_COLOR = "#5146E5";

export function colorFor(index: number): string {
  return PALETTE[index % PALETTE.length];
}
