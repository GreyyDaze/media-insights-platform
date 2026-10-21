import type { ReactNode } from "react";

import { FilterBar } from "@/components/FilterBar";
import { LazySection } from "@/components/LazySection";
import { PageHeader } from "@/components/PageHeader";
import { BudgetPanel, MarketSharePanel, SeasonalPanel } from "@/components/panels";
import type { Filters } from "@/state/filters";

interface CompositionPageProps {
  filters: Filters;
  onChange: (filters: Filters) => void;
}

export function CompositionPage({ filters, onChange }: CompositionPageProps): ReactNode {
  return (
    <>
      <PageHeader
        eyebrow="The mix"
        title="Composition"
        subtitle="How releases, budgets and returns are spread across genres and months"
      />
      <FilterBar filters={filters} onChange={onChange} />
      <div className="grid gap-6 xl:grid-cols-[3fr_2fr]">
        <LazySection>
          <MarketSharePanel filters={filters} />
        </LazySection>
        <LazySection>
          <BudgetPanel filters={filters} />
        </LazySection>
      </div>
      <LazySection>
        <SeasonalPanel filters={filters} />
      </LazySection>
    </>
  );
}
