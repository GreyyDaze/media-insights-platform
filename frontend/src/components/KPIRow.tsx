import type { ReactNode } from "react";

import type { Overview } from "@/api/types";
import { formatCompact, formatCurrencyCompact, formatDecimal, formatInt, formatRoi } from "@/lib/format";
import { EmptyState, ErrorState, LoadingState } from "./States";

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
  if (isLoading) return <LoadingState label="Loading KPIs…" />;
  if (error) return <ErrorState message={error} />;
  if (!overview) return <EmptyState label="No overview data." />;

  return (
    <div className="kpi-row">
      {buildKpis(overview).map((kpi) => (
        <article className="kpi" key={kpi.label}>
          <span className="kpi__label">{kpi.label}</span>
          <span className="kpi__value">{kpi.value}</span>
          <span className="kpi__hint">{kpi.hint}</span>
        </article>
      ))}
    </div>
  );
}
