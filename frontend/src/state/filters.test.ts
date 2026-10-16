import { describe, expect, it } from "vitest";

import {
  activeFilterCount,
  DEFAULT_FILTERS,
  resetFilters,
  setYearRange,
  toggleGenre,
  YEAR_MAX,
  YEAR_MIN,
} from "./filters";

describe("filter state", () => {
  it("toggles genres on and off", () => {
    const withGenre = toggleGenre(DEFAULT_FILTERS, "Drama");
    expect(withGenre.genres).toEqual(["Drama"]);

    const without = toggleGenre(withGenre, "Drama");
    expect(without.genres).toEqual([]);
  });

  it("clamps and orders the year range", () => {
    const range = setYearRange(DEFAULT_FILTERS, 2020, 1990);
    expect(range.yearFrom).toBe(1990);
    expect(range.yearTo).toBe(2020);

    expect(setYearRange(DEFAULT_FILTERS, 1800, 5000)).toMatchObject({
      yearFrom: YEAR_MIN,
      yearTo: YEAR_MAX,
    });
  });

  it("counts active filters and resets", () => {
    const filters = setYearRange(toggleGenre(DEFAULT_FILTERS, "Horror"), 2000, 2010);
    expect(activeFilterCount(filters)).toBe(2);
    expect(activeFilterCount(resetFilters())).toBe(0);
  });
});
