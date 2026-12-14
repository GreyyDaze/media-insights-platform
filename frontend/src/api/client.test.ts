import { describe, expect, it } from "vitest";

import { buildUrl } from "./client";
import { toRecords } from "./transform";

describe("buildUrl", () => {
  it("repeats list params and drops empty values", () => {
    const url = buildUrl("/api/trends/genre-roi", {
      genre: ["Drama", "Comedy"],
      year_from: 2000,
      year_to: null,
      empty: "",
    });
    expect(url).toContain("genre=Drama");
    expect(url).toContain("genre=Comedy");
    expect(url).toContain("year_from=2000");
    expect(url).not.toContain("year_to");
    expect(url).not.toContain("empty");
  });
});

describe("toRecords", () => {
  it("maps columns to row objects and keeps nulls as null", () => {
    const records = toRecords({
      columns: ["genre", "median_roi"],
      rows: [["Drama", 1.5], ["Comedy", null]],
      row_count: 2,
    });
    expect(records[0]).toEqual({ genre: "Drama", median_roi: 1.5 });
    expect(records[1]).toEqual({ genre: "Comedy", median_roi: null });
  });

  it("returns an empty array for an undefined dataset", () => {
    expect(toRecords(undefined)).toEqual([]);
  });
});
