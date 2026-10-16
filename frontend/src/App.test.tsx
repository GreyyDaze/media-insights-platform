import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DataSet, Overview } from "@/api/types";
import { App } from "./App";

const hooks = vi.hoisted(() => ({
  useOverview: vi.fn(),
  useGenreRoi: vi.fn(),
  useMarketShare: vi.fn(),
  useSeasonal: vi.fn(),
  useBudgetCohorts: vi.fn(),
  useTopTitles: vi.fn(),
  useAsk: vi.fn(),
}));

vi.mock("@/api/hooks", () => hooks);

const overview: Overview = {
  total_titles: 20000,
  total_genres: 19,
  total_revenue: 1_190_316_661_877,
  avg_rating: 6.5,
  avg_roi: 1.54,
  top_genre: "Romance",
};

function dataset(columns: string[], rows: DataSet["rows"]): DataSet {
  return { columns, rows, row_count: rows.length };
}

const resolved = (data: DataSet | Overview) => ({ data, isLoading: false, error: null });

describe("App", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hooks.useOverview.mockReturnValue(resolved(overview));
    hooks.useGenreRoi.mockReturnValue(
      resolved(
        dataset(
          ["genre", "release_year", "median_roi"],
          [
            ["Drama", 2000, 1.5],
            ["Drama", 2001, 1.8],
          ],
        ),
      ),
    );
    hooks.useMarketShare.mockReturnValue(
      resolved(dataset(["year", "genre", "market_share_pct"], [[2000, "Drama", 12]])),
    );
    hooks.useSeasonal.mockReturnValue(
      resolved(dataset(["month", "avg_roi"], [[1, 1.2]])),
    );
    hooks.useBudgetCohorts.mockReturnValue(
      resolved(dataset(["budget_quartile", "avg_roi"], [[1, 1.4]])),
    );
    hooks.useTopTitles.mockReturnValue(
      resolved(
        dataset(
          ["genre", "title_id", "title", "release_year", "rating", "vote_count", "rank_in_genre"],
          [["Drama", 1, "Alpha", 2000, 7.5, 1000, 1]],
        ),
      ),
    );
    hooks.useAsk.mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
      error: null,
      data: undefined,
      reset: vi.fn(),
    });
  });

  it("renders the KPIs and every dashboard panel", () => {
    render(<App />);

    expect(screen.getByText("20,000")).toBeInTheDocument();
    expect(screen.getByText("Romance", { selector: ".kpi__value" })).toBeInTheDocument();

    expect(screen.getByRole("region", { name: "Genre ROI over time" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Market share" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Seasonality" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Budget cohorts" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Top titles" })).toBeInTheDocument();
  });

  it("passes filter changes down to the filter-aware charts", async () => {
    render(<App />);

    await userEvent.click(screen.getByLabelText("Drama"));

    expect(hooks.useGenreRoi).toHaveBeenLastCalledWith(
      expect.objectContaining({ genres: ["Drama"] }),
    );
    expect(hooks.useMarketShare).toHaveBeenLastCalledWith(
      expect.objectContaining({ genres: ["Drama"] }),
    );
  });
});
