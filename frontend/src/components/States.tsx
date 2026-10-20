import type { ReactNode } from "react";

export function LoadingState({ label = "Loading…" }: { label?: string }): ReactNode {
  return (
    <div className="state state--loading" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      {label}
    </div>
  );
}

export function ErrorState({ message }: { message: string }): ReactNode {
  return (
    <div className="state state--error" role="alert">
      {message}
    </div>
  );
}

export function EmptyState({
  label = "No data for the selected filters. Try a wider year range or fewer genres.",
}: { label?: string }): ReactNode {
  return <div className="state state--empty">{label}</div>;
}

/** Shimmer placeholder shaped like a chart, shown while a panel loads. */
export function ChartSkeleton({ height = 300 }: { height?: number }): ReactNode {
  return (
    <div
      className="skeleton skeleton--chart"
      style={{ height }}
      role="status"
      aria-label="Loading chart"
    >
      <span className="skeleton__bar skeleton__bar--tall" />
      <span className="skeleton__bar" />
      <span className="skeleton__bar skeleton__bar--short" />
    </div>
  );
}
