import { describe, expect, it } from "vitest";

import type { Row } from "@/api/transform";
import { nextSort, pageSlice, sortRecords, totalPages } from "./table";

const rows: Row[] = [
  { title: "A", rating: 7, rank_in_genre: 2 },
  { title: "B", rating: 9, rank_in_genre: 1 },
  { title: "C", rating: 5, rank_in_genre: 3 },
];

describe("table helpers", () => {
  it("sorts numerically in both directions", () => {
    const asc = sortRecords(rows, { key: "rating", direction: "asc" });
    expect(asc.map((row) => row.title)).toEqual(["C", "A", "B"]);

    const desc = sortRecords(rows, { key: "rating", direction: "desc" });
    expect(desc.map((row) => row.title)).toEqual(["B", "A", "C"]);
  });

  it("toggles sort direction on the same column", () => {
    const first = nextSort(null, "rating");
    expect(first).toEqual({ key: "rating", direction: "asc" });
    expect(nextSort(first, "rating")).toEqual({ key: "rating", direction: "desc" });
    expect(nextSort(first, "title")).toEqual({ key: "title", direction: "asc" });
  });

  it("paginates", () => {
    expect(totalPages(10, 25)).toBe(1);
    expect(totalPages(100, 25)).toBe(4);
    expect(pageSlice([1, 2, 3, 4, 5], 1, 2)).toEqual([3, 4]);
  });
});
