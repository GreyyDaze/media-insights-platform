import type { ReactNode } from "react";

import { FilterSidebar } from "@/components/FilterSidebar";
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
        eyebrow="Composition"
        title="Market share & seasonality"
        subtitle="How the catalogue is distributed across genres, budgets and release months"
      />
      <FilterSidebar filters={filters} onChange={onChange} />
      <div className="grid grid--two">
        <LazySection>
          <MarketSharePanel filters={filters} />
        </LazySection>
        <LazySection>
          <BudgetPanel filters={filters} />
        </LazySection>
      </div>
      <div className="grid grid--full">
        <LazySection>
          <SeasonalPanel filters={filters} />
        </LazySection>
      </div>
    </>
  );
}
