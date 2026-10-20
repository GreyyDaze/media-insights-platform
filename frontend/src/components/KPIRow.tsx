import type { ReactNode } from "react";

import type { Overview } from "@/api/types";
import { formatCompact, formatCurrencyCompact, formatDecimal, formatInt, formatRoi } from "@/lib/format";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "./States";

interface KPIRowProps {
  overview?: Overview;
  isLoading?: boolean;
  error?: string | null;
}

interface Kpi {
  label: string;
  value: string;
  hint: string;
}

function buildKpis(overview: Overview): Kpi[] {
  return [
    { label: "Titles", value: formatInt(overview.total_titles), hint: "in the warehouse" },
    {
      label: "Total revenue",
      value: formatCurrencyCompact(overview.total_revenue),
      hint: "across all titles",
    },
    {
      label: "Avg ROI",
      value: formatRoi(overview.avg_roi),
      hint: `avg rating ${formatDecimal(overview.avg_rating, 1)}`,
    },
    { label: "Top genre", value: overview.top_genre, hint: `${formatCompact(overview.total_genres)} genres` },
  ];
}

export function KPIRow({ overview, isLoading = false, error = null }: KPIRowProps): ReactNode {
  if (isLoading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Loading KPIs">
        {[0, 1, 2, 3].map((index) => (
          <Card key={index} className="gap-2 py-4">
            <CardContent className="space-y-2 px-5">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-7 w-28" />
              <Skeleton className="h-3 w-24" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }
  if (error) return <ErrorState message={error} />;
  if (!overview) return <EmptyState label="No overview data." />;

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {buildKpis(overview).map((kpi) => (
        <Card key={kpi.label} className="gap-1.5 py-4">
          <CardContent className="space-y-1 px-5">
            <p className="text-xs font-medium text-muted-foreground">{kpi.label}</p>
            <p className="text-2xl font-semibold tracking-tight tabular-nums">{kpi.value}</p>
            <p className="text-xs text-muted-foreground">{kpi.hint}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
