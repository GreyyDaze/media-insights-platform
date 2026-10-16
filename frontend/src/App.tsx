import { useState, type ReactNode } from "react";

import { useOverview } from "@/api/hooks";
import { AskAIPanel } from "@/components/ask/AskAIPanel";
import { FilterSidebar } from "@/components/FilterSidebar";
import { KPIRow } from "@/components/KPIRow";
import { LazySection } from "@/components/LazySection";
import {
  BudgetPanel,
  GenreRoiPanel,
  MarketSharePanel,
  SeasonalPanel,
  TitlesPanel,
} from "@/components/panels";
import { errorMessage } from "@/lib/error";
import { DEFAULT_FILTERS, type Filters } from "@/state/filters";

export function App(): ReactNode {
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const overview = useOverview();

  return (
    <div className="app">
      <header className="app__header">
        <div>
          <h1>Media Insights Platform</h1>
          <p className="app__tagline">
            Genre performance, market share and seasonality across the catalogue
          </p>
        </div>
      </header>

      <div className="app__layout">
        <FilterSidebar filters={filters} onChange={setFilters} />

        <main className="app__content">
          <KPIRow
            overview={overview.data}
            isLoading={overview.isLoading}
            error={errorMessage(overview.error)}
          />

          <div className="chart-grid">
            <LazySection>
              <GenreRoiPanel filters={filters} />
            </LazySection>
            <LazySection>
              <MarketSharePanel filters={filters} />
            </LazySection>
            <LazySection>
              <SeasonalPanel filters={filters} />
            </LazySection>
            <LazySection>
              <BudgetPanel filters={filters} />
            </LazySection>
            <LazySection minHeight={480}>
              <TitlesPanel filters={filters} />
            </LazySection>
          </div>

          <AskAIPanel />
        </main>
      </div>
    </div>
  );
}
