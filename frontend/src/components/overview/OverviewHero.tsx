import { AlertTriangle } from "lucide-react";
import type { ReactNode } from "react";

import type { Overview } from "@/api/types";
import {
  formatCurrencyCompact,
  formatDecimal,
  formatInt,
  formatRoi,
} from "@/lib/format";
import { cn } from "@/lib/utils";

interface OverviewHeroProps {
  overview?: Overview;
  isLoading: boolean;
  error?: string | null;
}

function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded bg-muted", className)} aria-hidden="true" />;
}

function contextLine(overview: Overview): string {
  const parts: string[] = [];
  if (overview.total_titles > 0 && overview.total_revenue > 0) {
    parts.push(
      `An average of ${formatCurrencyCompact(overview.total_revenue / overview.total_titles)} per title`,
    );
  }
  if (overview.avg_roi > 0) {
    parts.push(`at a ${formatRoi(overview.avg_roi, overview.avg_roi >= 10 ? 1 : 2)} mean return`);
  }
  if (overview.latest_release_year) {
    parts.push(`catalogue through ${overview.latest_release_year}`);
  }
  return parts.length > 0 ? `${parts.join(" · ")}.` : "";
}

interface MetricRowProps {
  label: string;
  hint: string;
  value: ReactNode;
  valueClassName?: string;
}

function MetricRow({ label, hint, value, valueClassName }: MetricRowProps) {
  return (
    <div className="flex items-center justify-between gap-4 px-6 py-4 transition-colors duration-150 hover:bg-muted/40 sm:px-7">
      <div className="min-w-0">
        <dt className="text-[13px] font-medium text-foreground">{label}</dt>
        <dd className="mt-0.5 truncate text-[11px] text-muted-foreground">{hint}</dd>
      </div>
      <dd
        className={cn(
          "shrink-0 text-right text-2xl font-semibold tracking-tight tabular-nums",
          valueClassName,
        )}
      >
        {value}
      </dd>
    </div>
  );
}

/**
 * Headline figures as one asymmetric composition: a dominant revenue figure
 * beside a hairline-divided stack of supporting metrics — not four equal cards.
 */
export function OverviewHero({ overview, isLoading, error }: OverviewHeroProps) {
  return (
    <section
      aria-label="Headline figures"
      className="overflow-hidden rounded-2xl border bg-card shadow-[0_1px_2px_rgba(9,9,11,0.04)]"
    >
      <div className="grid lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="flex flex-col justify-between gap-6 border-b p-6 sm:p-8 lg:border-b-0 lg:border-r">
          <p className="eyebrow">Total revenue</p>
          {isLoading && (
            <div className="space-y-3" aria-hidden="true">
              <Skeleton className="h-14 w-56" />
              <Skeleton className="h-4 w-72 max-w-full" />
            </div>
          )}
          {!isLoading && error && (
            <p
              role="alert"
              className="flex items-start gap-2 text-sm leading-relaxed text-red-700"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {error}
            </p>
          )}
          {!isLoading && !error && overview && (
            <>
              <p className="font-display text-6xl leading-[0.95] tracking-tight tabular-nums sm:text-7xl">
                {formatCurrencyCompact(overview.total_revenue)}
              </p>
              <p className="max-w-[46ch] text-sm leading-relaxed text-muted-foreground">
                {contextLine(overview)}
              </p>
            </>
          )}
        </div>

        <dl className="grid grid-rows-3 divide-y">
          {isLoading ? (
            <>
              <div className="px-6 py-4 sm:px-7">
                <Skeleton className="h-8 w-full" />
              </div>
              <div className="px-6 py-4 sm:px-7">
                <Skeleton className="h-8 w-full" />
              </div>
              <div className="px-6 py-4 sm:px-7">
                <Skeleton className="h-8 w-full" />
              </div>
            </>
          ) : (
            overview && (
              <>
                <MetricRow
                  label="Titles"
                  hint={`in the catalogue${overview.latest_release_year ? ` · through ${overview.latest_release_year}` : ""}`}
                  value={formatInt(overview.total_titles)}
                />
                <MetricRow
                  label="Avg ROI"
                  hint={`avg rating ${formatDecimal(overview.avg_rating, 1)} / 10`}
                  value={formatRoi(overview.avg_roi, overview.avg_roi >= 10 ? 1 : 2)}
                />
                <MetricRow
                  label="Top genre"
                  hint={`${formatInt(overview.total_genres)} genres represented`}
                  value={overview.top_genre}
                  valueClassName="text-xl font-semibold tracking-tight"
                />
              </>
            )
          )}
        </dl>
      </div>
    </section>
  );
}
