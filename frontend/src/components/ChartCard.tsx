import { Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { ChartSkeleton, EmptyState, ErrorState } from "./States";

interface ChartCardProps {
  title: string;
  subtitle?: string;
  isLoading?: boolean;
  error?: string | null;
  isEmpty?: boolean;
  /** Plain-language takeaway rendered under the header (deterministic, no LLM). */
  insight?: string | null;
  /** Preset question that deep-links to Ask AI with this panel's context. */
  askPrompt?: string;
  children: ReactNode;
}

/** Shared frame for every chart/table panel: title + loading/error/empty states. */
export function ChartCard({
  title,
  subtitle,
  isLoading = false,
  error = null,
  isEmpty = false,
  insight = null,
  askPrompt,
  children,
}: ChartCardProps): ReactNode {
  return (
    <section
      aria-label={title}
      className="flex flex-col gap-4 rounded-xl border bg-card py-6 shadow-sm"
    >
      <div className="flex items-start justify-between gap-4 px-6">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold leading-none tracking-tight">{title}</h2>
          {subtitle ? (
            <p className="text-xs text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
        {askPrompt ? (
          <Button asChild variant="outline" size="sm" className="shrink-0">
            <Link to={`/ask?q=${encodeURIComponent(askPrompt)}`} title={askPrompt}>
              <Sparkles className="size-3.5" aria-hidden="true" />
              Ask about this
            </Link>
          </Button>
        ) : null}
      </div>

      {insight && !isLoading && !error && !isEmpty ? (
        <p className="flex items-start gap-1.5 px-6 text-xs text-muted-foreground">
          <Sparkles className="mt-px size-3.5 shrink-0 text-primary" aria-hidden="true" />
          <span>{insight}</span>
        </p>
      ) : null}

      <div className="px-6">
        {isLoading ? (
          <ChartSkeleton />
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
