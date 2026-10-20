import type { ReactNode } from "react";
import { Link } from "react-router-dom";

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
    <section className="card" aria-label={title}>
      <header className="card__header">
        <div className="card__heading">
          <h2 className="card__title">{title}</h2>
          {subtitle ? <p className="card__subtitle">{subtitle}</p> : null}
        </div>
        {askPrompt ? (
          <Link
            className="card__ask"
            to={`/ask?q=${encodeURIComponent(askPrompt)}`}
            title={askPrompt}
          >
            Ask about this
          </Link>
        ) : null}
      </header>
      {insight && !isLoading && !error && !isEmpty ? (
        <p className="card__insight">{insight}</p>
      ) : null}
      <div className="card__body">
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
