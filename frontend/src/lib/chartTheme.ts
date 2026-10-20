/** Shared Recharts styling so every chart matches the light surface. */

export const CHART_AXIS = {
  stroke: "#94a3b8",
  tick: { fontSize: 12, fill: "#64748b" },
} as const;

export const CHART_GRID = { stroke: "#e8ecf2" } as const;

export const CHART_TOOLTIP = {
  contentStyle: {
    background: "#ffffff",
    border: "1px solid #e4e8ee",
    borderRadius: 8,
    boxShadow: "0 8px 24px rgba(15, 23, 42, 0.12)",
    color: "#0f172a",
    fontSize: 13,
  },
  labelStyle: { color: "#0f172a", fontWeight: 600 },
  itemStyle: { color: "#334155" },
} as const;

export const CHART_LEGEND = {
  wrapperStyle: { fontSize: 12, color: "#64748b" },
} as const;
