import { describe, expect, it } from "vitest";

import type { DataSet, RowValue } from "@/api/types";
import {
  budgetCohortInsight,
  genreRoiInsight,
  marketShareInsight,
  seasonalInsight,
  topTitlesInsight,
} from "./insights";

function dataset(columns: string[], rows: RowValue[][]): DataSet {
  return { columns, rows, row_count: rows.length };
}

describe("insights", () => {
  it("names the highest-ROI genre and the laggard", () => {
    const data = dataset(
      ["genre", "release_year", "median_roi"],
      [
        ["Drama", 2000, 1.2],
        ["Drama", 2001, 1.4],
        ["Animation", 2000, 3.1],
        ["Animation", 2001, 3.3],
      ],
    );
    expect(genreRoiInsight(data)).toContain("Animation");
    expect(genreRoiInsight(data)).toContain("Drama");
  });

  it("uses the latest year for market share", () => {
    const data = dataset(
      ["year", "genre", "market_share_pct"],
      [
        [2000, "Drama", 50],
        [2000, "Comedy", 30],
        [2001, "Comedy", 40],
        [2001, "Drama", 35],
      ],
    );
    const insight = marketShareInsight(data);
    expect(insight).toContain("Comedy");
    expect(insight).toContain("2001");
    expect(insight).toContain("40.0%");
  });

  it("skips a thin trailing year for market share", () => {
    const data = dataset(
      ["year", "genre", "market_share_pct", "total_releases"],
      [
        [2017, "Drama", 30, 900],
        [2017, "Comedy", 20, 900],
        [2020, "Adventure", 25, 4],
        [2020, "Action", 25, 4],
      ],
    );
    const insight = marketShareInsight(data);
    expect(insight).toContain("Drama");
    expect(insight).toContain("2017");
    expect(insight).not.toContain("2020");
  });

  it("reports a tie at the top honestly", () => {
    const data = dataset(
      ["year", "genre", "market_share_pct", "total_releases"],
      [
        [2017, "Drama", 25, 900],
        [2017, "Action", 25, 900],
        [2017, "Comedy", 18, 900],
      ],
    );
    expect(marketShareInsight(data)).toBe(
      "Drama and Action each hold 25.0% of 2017 releases.",
    );
  });

  it("finds the strongest and weakest release months", () => {
    const data = dataset(
      ["month", "avg_roi"],
      [
        [1, 1.1],
        [7, 2.4],
        [12, 0.8],
      ],
    );
    const insight = seasonalInsight(data);
    expect(insight).toContain("Jul");
    expect(insight).toContain("Dec");
  });

  it("reports the best-performing budget cohort", () => {
    const data = dataset(
      ["budget_quartile", "avg_roi", "titles"],
      [
        [1, 2.5, 10],
        [2, 1.8, 10],
        [3, 1.2, 10],
        [4, 0.9, 10],
      ],
    );
    expect(budgetCohortInsight(data)).toContain("Lowest budgets");
  });

  it("picks the highest-rated title", () => {
    const data = dataset(
      ["title", "release_year", "rating", "vote_count"],
      [
        ["A", 1999, 7.1, 100],
        ["B", 2003, 8.9, 4200],
      ],
    );
    const insight = topTitlesInsight(data);
    expect(insight).toContain("B");
    expect(insight).toContain("2003");
    expect(insight).toContain("8.9");
  });

  it("returns null when there is no data", () => {
    expect(genreRoiInsight(undefined)).toBeNull();
    expect(marketShareInsight(dataset([], []))).toBeNull();
    expect(seasonalInsight(dataset([], []))).toBeNull();
    expect(budgetCohortInsight(dataset([], []))).toBeNull();
    expect(topTitlesInsight(dataset([], []))).toBeNull();
  });
});
