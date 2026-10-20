import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";

interface ExploreLink {
  to: string;
  kicker: string;
  label: string;
  description: string;
}

const DESTINATIONS: ExploreLink[] = [
  {
    to: "/composition",
    kicker: "Deep dive",
    label: "Composition",
    description: "Genre distribution, budget cohorts and release seasonality",
  },
  {
    to: "/titles",
    kicker: "Catalogue",
    label: "Titles",
    description: "The highest-rated title in every genre, with votes and rank",
  },
  {
    to: "/ask",
    kicker: "Natural language",
    label: "Ask AI",
    description: "Interrogate the catalogue in plain English, with cited SQL",
  },
];

/**
 * Borderless exploration band: the paths from headline numbers into deeper
 * analysis, set as an editorial index rather than promotional cards.
 */
export function ExploreRail() {
  return (
    <nav aria-label="Explore further" className="border-t border-border">
      <div className="grid divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {DESTINATIONS.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="group flex flex-col gap-1.5 py-5 transition-colors duration-200 hover:bg-black/[0.015] sm:px-6 sm:first:pl-0 sm:last:pr-0"
          >
            <span className="eyebrow text-[10px]! tracking-[0.14em]!">{item.kicker}</span>
            <span className="flex items-center gap-1.5 text-[13px] font-semibold tracking-tight text-foreground">
              {item.label}
              <ArrowUpRight
                className="size-3.5 -translate-x-1 text-muted-foreground opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100"
                aria-hidden="true"
              />
            </span>
            <span className="max-w-[36ch] text-xs leading-relaxed text-muted-foreground">
              {item.description}
            </span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
