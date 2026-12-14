import { useMutation, useQuery, type UseMutationResult, type UseQueryResult } from "@tanstack/react-query";

import type { Filters } from "@/state/filters";
import { apiGet, apiPost, type QueryParams } from "./client";
import type { AskResponse, Coverage, DataSet, HealthResponse, Overview } from "./types";

function filterParams(filters: Filters, options: { years?: boolean } = {}): QueryParams {
  const params: QueryParams = {};
  if (filters.genres.length > 0) params.genre = filters.genres;
  if (options.years) {
    params.year_from = filters.yearFrom;
    params.year_to = filters.yearTo;
  }
  return params;
}

export const queryKeys = {
  health: ["health"] as const,
  coverage: ["coverage"] as const,
  overview: (params: QueryParams) => ["overview", params] as const,
  genreRoi: (params: QueryParams) => ["genre-roi", params] as const,
  marketShare: (params: QueryParams) => ["market-share", params] as const,
  seasonal: ["seasonal"] as const,
  budgetCohorts: ["budget-cohorts"] as const,
  topTitles: (params: QueryParams) => ["top-titles", params] as const,
};

/** One query definition for every read-only dataset endpoint. */
function useDataset(
  key: readonly unknown[],
  path: string,
  params?: QueryParams,
): UseQueryResult<DataSet> {
  return useQuery({
    queryKey: key,
    queryFn: ({ signal }) => apiGet<DataSet>(path, params, signal),
  });
}

export function useHealth(): UseQueryResult<HealthResponse> {
  return useQuery({ queryKey: queryKeys.health, queryFn: () => apiGet<HealthResponse>("/api/health") });
}

export function useCoverage(): UseQueryResult<Coverage> {
  return useQuery({ queryKey: queryKeys.coverage, queryFn: () => apiGet<Coverage>("/api/coverage") });
}

export function useOverview(filters: Filters): UseQueryResult<Overview> {
  const params = filterParams(filters, { years: true });
  return useQuery({
    queryKey: queryKeys.overview(params),
    queryFn: ({ signal }) => apiGet<Overview>("/api/overview", params, signal),
  });
}

export function useGenreRoi(filters: Filters): UseQueryResult<DataSet> {
  const params = filterParams(filters, { years: true });
  return useDataset(queryKeys.genreRoi(params), "/api/trends/genre-roi", params);
}

export function useMarketShare(filters: Filters): UseQueryResult<DataSet> {
  const params = filterParams(filters, { years: true });
  return useDataset(queryKeys.marketShare(params), "/api/trends/market-share", params);
}

export function useSeasonal(): UseQueryResult<DataSet> {
  // The endpoint takes no genre/year filters; the key must not pretend it does.
  return useDataset(queryKeys.seasonal, "/api/trends/seasonal");
}

export function useBudgetCohorts(): UseQueryResult<DataSet> {
  return useDataset(queryKeys.budgetCohorts, "/api/overview/budget-cohorts");
}

export function useTopTitles(filters: Filters, limit = 100): UseQueryResult<DataSet> {
  const params: QueryParams = { ...filterParams(filters, { years: true }), limit };
  return useDataset(queryKeys.topTitles(params), "/api/top-items/titles", params);
}

/** Natural-language question -> SQL -> result. Not cached; no automatic retries. */
export function useAsk(): UseMutationResult<AskResponse, Error, string> {
  return useMutation({
    mutationFn: (question: string) => apiPost<AskResponse>("/api/ask", { question }),
  });
}
