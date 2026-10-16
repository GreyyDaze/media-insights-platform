import type { ReactNode } from "react";

import { FilterSidebar } from "@/components/FilterSidebar";
import { LazySection } from "@/components/LazySection";
import { PageHeader } from "@/components/PageHeader";
import { GenreRoiPanel } from "@/components/panels";
import type { Filters } from "@/state/filters";

interface PerformancePageProps {
  filters: Filters;
  onChange: (filters: Filters) => void;
}

export function PerformancePage({ filters, onChange }: PerformancePageProps): ReactNode {
  return (
    <>
      <PageHeader
        eyebrow="Performance"
        title="Genre ROI over time"
        subtitle="Median return (revenue ÷ budget) by release year for the leading genres"
      />
      <FilterSidebar filters={filters} onChange={onChange} />
      <div className="grid grid--full">
        <LazySection minHeight={360}>
          <GenreRoiPanel filters={filters} />
        </LazySection>
      </div>
    </>
  );
}
