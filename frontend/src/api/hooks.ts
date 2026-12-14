import { useMutation, useQuery, type UseMutationResult, type UseQueryResult } from "@tanstack/react-query";

import type { Filters } from "@/state/filters";
import { apiGet, apiPost, type QueryParams } from "./client";
import type { AskResponse, Coverage, DataSet, HealthResponse, Overview } from "./types";

interface QueryOptions {
  /** Gate fetching (e.g. until a lazy section scrolls into view). */
  enabled?: boolean;
}

function filterParams(filters: Filters, options: { years?: boolean } = {}): QueryParams {
  const params: QueryParams = {};
  if (filters.genres.length > 0) params.genre = filters.genres;
  if (options.years) {
    params.year_from = filters.yearFrom;
    params.year_to = filters.yearTo;
  }
  return params;
}

const STALE_TIME = 5 * 60 * 1000;

export const queryKeys = {
  health: ["health"] as const,
  coverage: ["coverage"] as const,
  overview: (params: QueryParams) => ["overview", params] as const,
  genreRoi: (params: QueryParams) => ["genre-roi", params] as const,
  marketShare: (params: QueryParams) => ["market-share", params] as const,
  revenueGrowth: (params: QueryParams) => ["revenue-growth", params] as const,
  seasonal: ["seasonal"] as const,
  budgetCohorts: ["budget-cohorts"] as const,
  topTitles: (params: QueryParams) => ["top-titles", params] as const,
};

export function useHealth(): UseQueryResult<HealthResponse> {
  return useQuery({
    queryKey: queryKeys.health,
    queryFn: () => apiGet<HealthResponse>("/api/health"),
    staleTime: STALE_TIME,
  });
}

export function useCoverage(): UseQueryResult<Coverage> {
  return useQuery({
    queryKey: queryKeys.coverage,
    queryFn: () => apiGet<Coverage>("/api/coverage"),
    staleTime: STALE_TIME,
  });
}

export function useOverview(filters: Filters): UseQueryResult<Overview> {
  const params = filterParams(filters, { years: true });
  return useQuery({
    queryKey: queryKeys.overview(params),
    queryFn: () => apiGet<Overview>("/api/overview", params),
    staleTime: STALE_TIME,
  });
}

export function useGenreRoi(
  filters: Filters,
  options: QueryOptions = {},
): UseQueryResult<DataSet> {
  const params = filterParams(filters, { years: true });
  return useQuery({
    queryKey: queryKeys.genreRoi(params),
    queryFn: () => apiGet<DataSet>("/api/trends/genre-roi", params),
    staleTime: STALE_TIME,
    enabled: options.enabled ?? true,
  });
}

export function useMarketShare(
  filters: Filters,
  options: QueryOptions = {},
): UseQueryResult<DataSet> {
  const params = filterParams(filters, { years: true });
  return useQuery({
    queryKey: queryKeys.marketShare(params),
    queryFn: () => apiGet<DataSet>("/api/trends/market-share", params),
    staleTime: STALE_TIME,
    enabled: options.enabled ?? true,
  });
}

export function useSeasonal(options: QueryOptions = {}): UseQueryResult<DataSet> {
  // No genre/year filtering on this endpoint: the view is aggregated over all
  // releases, so the query key must not pretend filters change the result.
  return useQuery({
    queryKey: queryKeys.seasonal,
    queryFn: () => apiGet<DataSet>("/api/trends/seasonal"),
    staleTime: STALE_TIME,
    enabled: options.enabled ?? true,
  });
}

export function useBudgetCohorts(options: QueryOptions = {}): UseQueryResult<DataSet> {
  // Same as useSeasonal: the endpoint takes no genre/year filters.
  return useQuery({
    queryKey: queryKeys.budgetCohorts,
    queryFn: () => apiGet<DataSet>("/api/overview/budget-cohorts"),
    staleTime: STALE_TIME,
    enabled: options.enabled ?? true,
  });
}

export function useTopTitles(
  filters: Filters,
  limit = 100,
  options: QueryOptions = {},
): UseQueryResult<DataSet> {
  const params: QueryParams = { ...filterParams(filters, { years: true }), limit };
  return useQuery({
    queryKey: queryKeys.topTitles(params),
    queryFn: () => apiGet<DataSet>("/api/top-items/titles", params),
    staleTime: STALE_TIME,
    enabled: options.enabled ?? true,
  });
}

/** Natural-language question -> SQL -> result. Not cached; no automatic retries. */
export function useAsk(): UseMutationResult<AskResponse, Error, string> {
  return useMutation({
    mutationFn: (question: string) => apiPost<AskResponse>("/api/ask", { question }),
  });
}
