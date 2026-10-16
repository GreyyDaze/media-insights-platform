import type { ReactNode } from "react";

import { FilterSidebar } from "@/components/FilterSidebar";
import { LazySection } from "@/components/LazySection";
import { PageHeader } from "@/components/PageHeader";
import { TitlesPanel } from "@/components/panels";
import type { Filters } from "@/state/filters";

interface TitlesPageProps {
  filters: Filters;
  onChange: (filters: Filters) => void;
}

export function TitlesPage({ filters, onChange }: TitlesPageProps): ReactNode {
  return (
    <>
      <PageHeader
        eyebrow="Titles"
        title="Top-rated titles"
        subtitle="The highest-rated title in each genre, sortable and paginated"
      />
      <FilterSidebar filters={filters} onChange={onChange} />
      <LazySection minHeight={480}>
        <TitlesPanel filters={filters} />
      </LazySection>
    </>
  );
}
