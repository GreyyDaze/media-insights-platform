import type { ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";

export function ErrorState({ message }: { message: string }): ReactNode {
  return (
    <div
      className="rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
      role="alert"
    >
      {message}
    </div>
  );
}

export function EmptyState({
  label = "No data for the selected filters. Try a wider year range or fewer genres.",
  hint = "Adjust the filters above and try again.",
}: { label?: string; hint?: string }): ReactNode {
  return (
    <div className="flex flex-col items-center justify-center gap-1 py-10 text-center">
      <p className="text-sm font-medium">{label}</p>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** Shimmer placeholder shaped like a chart, shown while a panel loads. */
export function ChartSkeleton({ height = 300 }: { height?: number }): ReactNode {
  return (
    <div
      className="flex items-end gap-3"
      style={{ height }}
      role="status"
      aria-label="Loading chart"
    >
      <Skeleton className="h-3/4 w-full rounded-md" />
      <Skeleton className="h-1/2 w-full rounded-md" />
      <Skeleton className="h-2/3 w-full rounded-md" />
    </div>
  );
}

/** Shimmer placeholder shaped like table rows, shown while a table loads. */
export function TableSkeleton({ rows = 8 }: { rows?: number }): ReactNode {
  return (
    <div className="space-y-4" role="status" aria-label="Loading table">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-3">
          <Skeleton className="h-3.5 w-[38%] rounded-md" />
          <Skeleton className="h-3.5 w-[16%] rounded-md" />
          <Skeleton className="h-3.5 w-[10%] rounded-md" />
          <Skeleton className="h-3.5 w-[10%] rounded-md" />
          <Skeleton className="ml-auto h-3.5 w-[9%] rounded-md" />
        </div>
      ))}
    </div>
  );
}
