import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Coverage, DataSet, Overview } from "@/api/types";
import { App } from "./App";

const hooks = vi.hoisted(() => ({
  useOverview: vi.fn(),
  useCoverage: vi.fn(),
  useGenreRoi: vi.fn(),
  useMarketShare: vi.fn(),
  useSeasonal: vi.fn(),
  useBudgetCohorts: vi.fn(),
  useTopTitles: vi.fn(),
  useAsk: vi.fn(),
  useHealth: vi.fn(),
}));

vi.mock("@/api/hooks", () => hooks);

const overview: Overview = {
  total_titles: 20000,
  titles_with_revenue: 9000,
  total_genres: 19,
  total_revenue: 1_190_316_661_877,
  avg_rating: 6.5,
  avg_roi: 1.54,
  roi_sample: 1500,
  top_genre: "Romance",
  latest_release_year: 2017,
};

function dataset(columns: string[], rows: DataSet["rows"]): DataSet {
  return { columns, rows, row_count: rows.length };
}

const resolved = (data: DataSet | Overview | Coverage) => ({
  data,
  isLoading: false,
  error: null,
});

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <App />
    </MemoryRouter>,
  );
}

describe("App", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hooks.useOverview.mockReturnValue(resolved(overview));
    hooks.useCoverage.mockReturnValue(resolved({ min_year: 1874, max_year: 2026 }));
    hooks.useHealth.mockReturnValue({
      data: { status: "ok", version: "0.1.0", database: true, cache: "redis" },
      isLoading: false,
      error: null,
    });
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
      mutateAsync: vi.fn(),
      isPending: false,
      error: null,
      data: undefined,
      reset: vi.fn(),
    });
  });

  it("shows the overview KPIs and primary navigation", () => {
    renderAt("/");

    expect(screen.getByText("20,000")).toBeInTheDocument();
    expect(screen.getByText("Romance")).toBeInTheDocument();

    for (const label of ["Overview", "Composition", "Titles", "Ask AI"]) {
      expect(screen.getByRole("link", { name: label })).toBeInTheDocument();
    }
  });

  it("renders the KPIs and the genre ROI trend on the overview page", () => {
    renderAt("/");
    expect(screen.getByText("20,000")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Genre ROI over time" })).toBeInTheDocument();
  });

  it("renders the composition and seasonality panels", () => {
    renderAt("/composition");
    expect(screen.getByRole("region", { name: "Genre mix" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Budget cohorts" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Seasonality" })).toBeInTheDocument();
  });

  it("hydrates filters from shareable URL params", () => {
    renderAt("/?genre=Drama&year_from=1990&year_to=2000");

    expect(screen.getByText("1990–2000")).toBeInTheDocument();
    expect(screen.getByText("Drama", { selector: ".token" })).toBeInTheDocument();
  });

  it("pre-fills Ask from a deep-linked question", () => {
    renderAt("/ask?q=Which%20genres%20have%20the%20best%20ROI%3F");

    expect(screen.getByLabelText(/ask a question/i)).toHaveValue(
      "Which genres have the best ROI?",
    );
  });

  it("renders the titles table page", () => {
    renderAt("/titles");
    expect(screen.getByRole("region", { name: "Top titles" })).toBeInTheDocument();
  });

  it("passes filter changes down to the filter-aware charts", async () => {
    renderAt("/");

    await userEvent.click(screen.getByRole("button", { name: /all genres/i }));
    await userEvent.click(screen.getByLabelText("Drama"));

    expect(hooks.useGenreRoi).toHaveBeenLastCalledWith(
      expect.objectContaining({ genres: ["Drama"] }),
    );
  });
});
