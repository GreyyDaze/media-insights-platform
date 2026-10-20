import { ArrowUpRight, BarChart3, ListChecks, Sparkles } from "lucide-react";
import type { ComponentType } from "react";
import { Link } from "react-router-dom";

interface ExploreLink {
  to: string;
  label: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
}

const DESTINATIONS: ExploreLink[] = [
  {
    to: "/composition",
    label: "Composition",
    description: "Market share, budget cohorts & seasonality",
    icon: BarChart3,
  },
  {
    to: "/titles",
    label: "Titles",
    description: "Highest-rated title in every genre",
    icon: ListChecks,
  },
  {
    to: "/ask",
    label: "Ask AI",
    description: "Interrogate the catalogue in plain English",
    icon: Sparkles,
  },
];

/**
 * Hairline-divided strip of next steps — the paths from headline numbers
 * into deeper analysis.
 */
export function ExploreRail() {
  return (
    <nav aria-label="Explore further" className="grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-3">
      {DESTINATIONS.map((item) => (
        <Link
          key={item.to}
          to={item.to}
          className="group flex items-start gap-3 bg-card px-5 py-4 transition-colors duration-150 hover:bg-muted/50"
        >
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors duration-150 group-hover:bg-primary/10 group-hover:text-primary">
            <item.icon className="size-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1 text-[13px] font-semibold tracking-tight text-foreground">
              {item.label}
              <ArrowUpRight
                className="size-3.5 -translate-x-0.5 translate-y-0 text-muted-foreground opacity-0 transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100"
                aria-hidden="true"
              />
            </span>
            <span className="mt-0.5 block truncate text-xs text-muted-foreground">
              {item.description}
            </span>
          </span>
        </Link>
      ))}
    </nav>
  );
}
