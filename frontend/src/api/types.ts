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
  titles_with_revenue: number;
  total_genres: number;
  total_revenue: number;
  avg_rating: number;
  avg_roi: number;
  roi_sample: number;
  top_genre: string;
  latest_release_year: number | null;
}

export interface Coverage {
  min_year: number | null;
  max_year: number | null;
}

export interface HealthResponse {
  status: string;
  version: string;
  database: boolean;
  cache: string;
}

export type Confidence = "high" | "medium" | "low";

/** Response from `POST /api/ask`. */
export interface AskResponse {
  question: string;
  sql: string | null;
  columns: string[];
  rows: RowValue[][];
  row_count: number;
  summary: string;
  confidence: Confidence;
  assumptions: string[];
  warnings: string[];
  rejected: boolean;
  reason: string | null;
  /** Which data source answered: `postgres` (serving) or `bigquery` (warehouse). */
  source: "postgres" | "bigquery";
}
