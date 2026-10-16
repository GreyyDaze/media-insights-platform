/** Shared API response/domain types. */

export type RowValue = string | number | boolean | null;

/** Tabular payload returned by every analytical endpoint. */
export interface DataSet {
  columns: string[];
  rows: RowValue[][];
  row_count: number;
  cached?: boolean;
}

/** Headline figures from `GET /api/overview`. */
export interface Overview {
  total_titles: number;
  total_genres: number;
  total_revenue: number;
  avg_rating: number;
  avg_roi: number;
  top_genre: string;
}

export interface HealthResponse {
  status: string;
  version: string;
  database: boolean;
  cache: string;
}
