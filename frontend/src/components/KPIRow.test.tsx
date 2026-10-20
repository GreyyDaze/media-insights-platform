import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { Overview } from "@/api/types";
import { KPIRow } from "./KPIRow";

const overview: Overview = {
  total_titles: 20000,
  total_genres: 19,
  total_revenue: 1_190_316_661_877,
  avg_rating: 6.5,
  avg_roi: 1.54,
  top_genre: "Romance",
  latest_release_year: 2017,
};

describe("KPIRow", () => {
  it("renders headline figures", () => {
    render(<KPIRow overview={overview} />);
    expect(screen.getByText("Titles")).toBeInTheDocument();
    expect(screen.getByText("20,000")).toBeInTheDocument();
    expect(screen.getByText("Romance")).toBeInTheDocument();
    expect(screen.getByText("1.54×")).toBeInTheDocument();
  });

  it("shows an error state", () => {
    render(<KPIRow error="boom" />);
    expect(screen.getByRole("alert")).toHaveTextContent("boom");
  });
});
