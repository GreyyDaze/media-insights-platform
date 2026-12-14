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

function isCurrentYear(year: number): boolean {
  return year === new Date().getFullYear();
}

function contextLine(overview: Overview): string {
  const parts: string[] = [];
  if (overview.total_titles > 0 && overview.total_revenue > 0) {
    // Divide by titles that actually report revenue; dividing by every title
    // understates the average ~5x because most titles have no revenue figure.
    const reporting = overview.titles_with_revenue > 0 ? overview.titles_with_revenue : overview.total_titles;
    parts.push(
      `An average of ${formatCurrencyCompact(overview.total_revenue / reporting)} revenue per title that reports revenue`,
    );
  }
  if (overview.avg_roi > 0) {
    const multiple = formatRoi(overview.avg_roi, overview.avg_roi >= 10 ? 1 : 2);
    parts.push(
      overview.roi_sample > 0
        ? `${multiple} revenue per dollar of budget, on average across ${formatInt(overview.roi_sample)} titles with both figures`
        : `${multiple} revenue per dollar of budget, on average`,
    );
  }
  if (overview.latest_release_year) {
    parts.push(
      isCurrentYear(overview.latest_release_year)
        ? `${overview.latest_release_year} is year to date`
        : `includes releases through ${overview.latest_release_year}`,
    );
  }
  return parts.length > 0 ? `${parts.join(" · ")}.` : "";
}

interface MetricProps {
  label: string;
  hint: string;
  value: ReactNode;
  valueClassName?: string;
}

function Metric({ label, hint, value, valueClassName }: MetricProps) {
  return (
    <div className="flex flex-col gap-1.5 px-6 py-5 transition-colors duration-200 hover:bg-border/20 sm:px-8">
      <p className="eyebrow tracking-[0.12em]!">{label}</p>
      <p className={cn("leading-none tabular-nums", valueClassName)}>{value}</p>
      <p className="text-xs leading-snug text-muted-foreground">{hint}</p>
    </div>
  );
}

/**
 * The page's financial centerpiece: a dominant serif revenue figure on white,
 * over a warm-tinted triptych of supporting metrics divided by hairlines.
 */
export function OverviewHero({ overview, isLoading, error }: OverviewHeroProps) {
  return (
    <section aria-label="Headline figures" className="surface-raised overflow-hidden rounded-2xl">
      <div className="flex flex-col justify-center p-6 sm:p-8">
        <p className="eyebrow">Total revenue</p>
        {isLoading && (
          <div className="mt-5 space-y-4" aria-hidden="true">
            <Skeleton className="h-14 w-64" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </div>
        )}
        {!isLoading && error && (
          <p role="alert" className="mt-4 flex items-start gap-2 text-sm leading-relaxed text-red-700">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {error}
          </p>
        )}
        {!isLoading && !error && overview && (
          <>
            <p className="figure-display mt-5 text-7xl sm:text-[80px]">
              {formatCurrencyCompact(overview.total_revenue)}
            </p>
            <p className="mt-4 max-w-[58ch] text-sm leading-relaxed text-muted-foreground">
              {contextLine(overview)}
            </p>
          </>
        )}
      </div>

      <dl className="grid grid-cols-1 divide-y divide-border border-t bg-[#fafaf8] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {isLoading ? (
          <>
            <div className="px-6 py-5 sm:px-8">
              <Skeleton className="h-12 w-full" />
            </div>
            <div className="px-6 py-5 sm:px-8">
              <Skeleton className="h-12 w-full" />
            </div>
            <div className="px-6 py-5 sm:px-8">
              <Skeleton className="h-12 w-full" />
            </div>
          </>
        ) : (
          overview && (
            <>
              <Metric
                label="Titles"
                hint={
                  overview.latest_release_year
                    ? isCurrentYear(overview.latest_release_year)
                      ? `Released through ${overview.latest_release_year} (year to date)`
                      : `Released through ${overview.latest_release_year}`
                    : "In the selected range"
                }
                value={formatInt(overview.total_titles)}
                valueClassName="text-[26px] font-semibold tracking-[-0.02em]"
              />
              <Metric
                label="Average ROI"
                hint={`Audience rating ${formatDecimal(overview.avg_rating, 1)} / 10 on average`}
                value={formatRoi(overview.avg_roi, overview.avg_roi >= 10 ? 1 : 2)}
                valueClassName="text-[26px] font-semibold tracking-[-0.02em]"
              />
              <Metric
                label="Most-released genre"
                hint={
                  overview.total_genres === 1
                    ? "Across 1 genre"
                    : `Across ${formatInt(overview.total_genres)} genres`
                }
                value={overview.top_genre}
                valueClassName="font-display text-[30px] font-normal tracking-normal"
              />
            </>
          )
        )}
      </dl>

      <p className="border-t px-6 py-3 text-[11px] leading-relaxed text-muted-foreground sm:px-8">
        Revenue and budgets are as reported and can be missing
        {overview && overview.total_titles > 0
          ? ` (revenue is reported for ${formatInt(overview.titles_with_revenue)} of ${formatInt(overview.total_titles)} titles)`
          : ""}
        ; the average return uses only titles with both figures. Ratings are audience scores,
        and a title can count in more than one genre.
      </p>
    </section>
  );
}
