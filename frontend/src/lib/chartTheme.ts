/** Shared Recharts styling so every chart matches the card surface. */

export const CHART_AXIS = {
  stroke: "transparent",
  tick: { fontSize: 12, fill: "#71717a" },
  axisLine: false,
  tickLine: false,
} as const;

export const CHART_GRID = { stroke: "#e4e4e7", vertical: false } as const;

export const CHART_TOOLTIP = {
  cursor: { stroke: "#a1a1aa", strokeDasharray: "3 3" },
  contentStyle: {
    background: "#ffffff",
    border: "1px solid #e4e4e7",
    borderRadius: 8,
    boxShadow: "0 4px 16px rgba(9, 9, 11, 0.08)",
    color: "#09090b",
    fontSize: 12,
    padding: "8px 10px",
  },
  labelStyle: { color: "#09090b", fontWeight: 600 },
  itemStyle: { color: "#52525b" },
} as const;

export const CHART_LEGEND = {
  wrapperStyle: { fontSize: 12, color: "#71717a", paddingTop: 8 },
} as const;
