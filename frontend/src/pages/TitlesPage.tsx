import type { ReactNode } from "react";

import { FilterBar } from "@/components/FilterBar";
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
        eyebrow="Browse"
        title="Titles"
        subtitle="The best-reviewed title in every genre — sortable and filtered by the controls above"
      />
      <FilterBar filters={filters} onChange={onChange} />
      <LazySection minHeight={480}>
        <TitlesPanel filters={filters} />
      </LazySection>
    </>
  );
}
