import { describe, expect, it } from "vitest";

import type { Row } from "@/api/transform";
import { pivotSeries } from "./series";

const rows: Row[] = [
  { genre: "Drama", release_year: 2000, median_roi: 1 },
  { genre: "Drama", release_year: 2001, median_roi: 2 },
  { genre: "Comedy", release_year: 2000, median_roi: 5 },
  { genre: "Comedy", release_year: 2001, median_roi: 5 },
  { genre: "Horror", release_year: 2000, median_roi: 0.5 },
];

describe("pivotSeries", () => {
  it("pivots long rows into one row per x value with a column per group", () => {
    const { data, groups } = pivotSeries(rows, {
      xKey: "release_year",
      groupKey: "genre",
      valueKey: "median_roi",
    });
    expect(groups[0]).toBe("Comedy"); // latest-year (2001) leader first
    expect(data).toHaveLength(2);
    expect(data[0]).toMatchObject({ x: 2000, Comedy: 5 });
    expect(data[0].Drama).toBe(1);
  });

  it("keeps only the top N groups by magnitude", () => {
    const { groups } = pivotSeries(rows, {
      xKey: "release_year",
      groupKey: "genre",
      valueKey: "median_roi",
      maxGroups: 2,
    });
    expect(groups).toHaveLength(2);
    expect(groups).not.toContain("Horror");
  });

  it("returns an empty pivot for empty input", () => {
    const result = pivotSeries([], {
      xKey: "release_year",
      groupKey: "genre",
      valueKey: "median_roi",
    });
    expect(result).toEqual({ data: [], groups: [] });
  });
});
