import type { ReactNode } from "react";

import {
  useBudgetCohorts,
  useGenreRoi,
  useMarketShare,
  useSeasonal,
  useTopTitles,
} from "@/api/hooks";
import { errorMessage } from "@/lib/error";
import type { Filters } from "@/state/filters";
import { BudgetCohortChart } from "./charts/BudgetCohortChart";
import { MarketShareChart } from "./charts/MarketShareChart";
import { SeasonalHeatmap } from "./charts/SeasonalHeatmap";
import { GenreRoiExplorer } from "./overview/GenreRoiExplorer";
import { TitlesTable } from "./TitlesTable";

/**
 * Panels own their data hooks so that mounting them (inside a LazySection)
 * is what triggers the fetch -- below-the-fold panels stay idle until visible.
 */

export function GenreRoiPanel({ filters }: { filters: Filters }): ReactNode {
  const query = useGenreRoi(filters);
  return (
    <GenreRoiExplorer
      dataset={query.data}
      isLoading={query.isLoading}
      error={errorMessage(query.error)}
    />
  );
}

export function MarketSharePanel({ filters }: { filters: Filters }): ReactNode {
  const query = useMarketShare(filters);
  return (
    <MarketShareChart
      dataset={query.data}
      isLoading={query.isLoading}
      error={errorMessage(query.error)}
    />
  );
}

export function SeasonalPanel(): ReactNode {
  const query = useSeasonal();
  return (
    <SeasonalHeatmap
      dataset={query.data}
      isLoading={query.isLoading}
      error={errorMessage(query.error)}
    />
  );
}

export function BudgetPanel(): ReactNode {
  const query = useBudgetCohorts();
  return (
    <BudgetCohortChart
      dataset={query.data}
      isLoading={query.isLoading}
      error={errorMessage(query.error)}
    />
  );
}

export function TitlesPanel({ filters }: { filters: Filters }): ReactNode {
  const query = useTopTitles(filters);
  return (
    <TitlesTable
      dataset={query.data}
      isLoading={query.isLoading}
      error={errorMessage(query.error)}
    />
  );
}
