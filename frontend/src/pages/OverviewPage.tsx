import type { ReactNode } from "react";

import { useOverview } from "@/api/hooks";
import { FilterSidebar } from "@/components/FilterSidebar";
import { KPIRow } from "@/components/KPIRow";
import { LazySection } from "@/components/LazySection";
import { PageHeader } from "@/components/PageHeader";
import { GenreRoiPanel } from "@/components/panels";
import { errorMessage } from "@/lib/error";
import type { Filters } from "@/state/filters";

interface OverviewPageProps {
  filters: Filters;
  onChange: (filters: Filters) => void;
}

export function OverviewPage({ filters, onChange }: OverviewPageProps): ReactNode {
  const overview = useOverview();

  return (
    <>
      <PageHeader
        eyebrow="Overview"
        title="Media Insights Platform"
        subtitle="Headline figures and genre return trends across the catalogue"
      />
      <FilterSidebar filters={filters} onChange={onChange} />
      <KPIRow
        overview={overview.data}
        isLoading={overview.isLoading}
        error={errorMessage(overview.error)}
      />
      <div className="grid grid--full">
        <LazySection minHeight={360}>
          <GenreRoiPanel filters={filters} />
        </LazySection>
      </div>
    </>
  );
}
