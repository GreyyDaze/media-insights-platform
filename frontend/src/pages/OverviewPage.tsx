import type { ReactNode } from "react";

import { useGenreRoi, useOverview } from "@/api/hooks";
import { FilterBar } from "@/components/FilterBar";
import { LazySection } from "@/components/LazySection";
import { ExploreRail } from "@/components/overview/ExploreRail";
import { GenreRoiExplorer } from "@/components/overview/GenreRoiExplorer";
import { OverviewHero } from "@/components/overview/OverviewHero";
import { errorMessage } from "@/lib/error";
import type { Filters } from "@/state/filters";

interface OverviewPageProps {
  filters: Filters;
  onChange: (filters: Filters) => void;
}

export function OverviewPage({ filters, onChange }: OverviewPageProps): ReactNode {
  const overview = useOverview();
  const genreRoi = useGenreRoi(filters);

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <div>
          <p className="eyebrow">Catalogue intelligence</p>
          <h1 className="mt-1.5 text-[26px] font-semibold tracking-[-0.02em]">Overview</h1>
        </div>
      </header>
      <FilterBar filters={filters} onChange={onChange} />
      <OverviewHero
        overview={overview.data}
        isLoading={overview.isLoading}
        error={errorMessage(overview.error)}
      />
      <LazySection minHeight={340}>
        <GenreRoiExplorer
          dataset={genreRoi.data}
          isLoading={genreRoi.isLoading}
          error={errorMessage(genreRoi.error)}
        />
      </LazySection>
      <ExploreRail />
    </>
  );
}
