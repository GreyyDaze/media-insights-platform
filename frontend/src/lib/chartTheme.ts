/** Shared Recharts styling so every chart matches the raised white surfaces. */

export const CHART_AXIS = {
  stroke: "transparent",
  tick: { fontSize: 11, fill: "#9a9a94" },
  axisLine: false,
  tickLine: false,
} as const;

export const CHART_GRID = { stroke: "#efefec", vertical: false } as const;

export const CHART_TOOLTIP = {
  cursor: { stroke: "#d8d8d3", strokeDasharray: "3 3" },
  contentStyle: {
    background: "#ffffff",
    border: "1px solid #e8e8e5",
    borderRadius: 12,
    boxShadow: "0 16px 40px -16px rgba(24, 25, 27, 0.22)",
    color: "#18191b",
    fontSize: 12,
    padding: "10px 12px",
  },
  labelStyle: { color: "#18191b", fontWeight: 600 },
  itemStyle: { color: "#777a80" },
} as const;
