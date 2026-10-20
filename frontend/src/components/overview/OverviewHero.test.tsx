import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { Overview } from "@/api/types";
import { OverviewHero } from "./OverviewHero";

const overview: Overview = {
  total_titles: 45_433,
  total_genres: 20,
  total_revenue: 509_400_000_000,
  avg_rating: 5.6,
  avg_roi: 9.04,
  top_genre: "Drama",
  latest_release_year: 2017,
};

describe("OverviewHero", () => {
  it("renders the dominant revenue figure with supporting metrics", () => {
    render(<OverviewHero overview={overview} isLoading={false} error={null} />);

    expect(screen.getByText("$509.4B")).toBeInTheDocument();
    expect(screen.getByText("45,433")).toBeInTheDocument();
    expect(screen.getByText("Drama")).toBeInTheDocument();
    expect(screen.getByText("9.04×")).toBeInTheDocument();
    expect(screen.getByText(/average of \$11\.2M per title/)).toBeInTheDocument();
  });

  it("shows a skeleton while loading", () => {
    const { container } = render(<OverviewHero isLoading error={null} />);
    expect(container.querySelectorAll(".animate-pulse").length).toBeGreaterThan(0);
  });

  it("surfaces fetch errors", () => {
    render(<OverviewHero isLoading={false} error="Overview unavailable" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Overview unavailable");
  });
});
