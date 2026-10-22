import { ArrowUpRight, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { ChartSkeleton, EmptyState, ErrorState, TableSkeleton } from "./States";

interface ChartCardProps {
  title: string;
  subtitle?: string;
  isLoading?: boolean;
  error?: string | null;
  isEmpty?: boolean;
  /** Placeholder shape while loading: chart panels or table rows. */
  skeleton?: "chart" | "table";
  /** Plain-language takeaway rendered under the header (deterministic, no LLM). */
  insight?: string | null;
  /** Preset question that deep-links to Ask AI with this panel's context. */
  askPrompt?: string;
  children: ReactNode;
}

/** Shared raised panel for every chart/table section, styled like the Overview explorer. */
export function ChartCard({
  title,
  subtitle,
  isLoading = false,
  error = null,
  isEmpty = false,
  skeleton = "chart",
  insight = null,
  askPrompt,
  children,
}: ChartCardProps): ReactNode {
  return (
    <section
      aria-label={title}
      className="surface-raised flex h-full flex-col overflow-hidden rounded-2xl"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 px-6 py-5 sm:px-8">
        <div>
          <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
          {subtitle ? (
            <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
        {askPrompt ? (
          <Link
            to={`/ask?q=${encodeURIComponent(askPrompt)}`}
            title={askPrompt}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors duration-200 hover:bg-secondary hover:text-primary"
          >
            <Sparkles className="size-3.5" aria-hidden="true" />
            Ask about this
            <ArrowUpRight className="size-3" aria-hidden="true" />
          </Link>
        ) : null}
      </div>

      {insight && !isLoading && !error && !isEmpty ? (
        <p className="flex items-start gap-2.5 border-y border-border/70 px-6 py-3.5 text-[13px] leading-relaxed sm:px-8">
          <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
          <span>{insight}</span>
        </p>
      ) : null}

      <div className="flex flex-1 flex-col px-6 py-5 sm:px-8">
        {isLoading ? (
          skeleton === "table" ? <TableSkeleton /> : <ChartSkeleton />
        ) : error ? (
          <ErrorState message={error} />
        ) : isEmpty ? (
          <EmptyState />
        ) : (
          children
        )}
      </div>
    </section>
  );
}
