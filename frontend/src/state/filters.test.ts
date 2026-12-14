import { describe, expect, it } from "vitest";

import {
  activeFilterCount,
  DEFAULT_FILTERS,
  DEFAULT_YEAR_FROM,
  resetFilters,
  setYearRange,
  toggleGenre,
  YEAR_ABS_MAX,
  YEAR_ABS_MIN,
  YEAR_MAX,
  YEAR_MIN,
  filtersFromParams,
  withFilters,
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

describe("filtersFromParams", () => {
  it("returns defaults for an empty query", () => {
    expect(filtersFromParams(new URLSearchParams())).toEqual(DEFAULT_FILTERS);
  });

  it("reads genres and a year range", () => {
    const params = new URLSearchParams("genre=Drama&genre=Comedy&year_from=1990&year_to=2010");
    expect(filtersFromParams(params)).toEqual({
      genres: ["Drama", "Comedy"],
      yearFrom: 1990,
      yearTo: 2010,
    });
  });

  it("ignores unknown genres, duplicates and bad years", () => {
    const params = new URLSearchParams("genre=Drama&genre=Drama&genre=Nope&year_from=abc");
    expect(filtersFromParams(params)).toEqual({
      genres: ["Drama"],
      yearFrom: DEFAULT_YEAR_FROM,
      yearTo: YEAR_MAX,
    });
  });

  it("clamps years into the supported range", () => {
    const params = new URLSearchParams("year_from=1700&year_to=2200");
    expect(filtersFromParams(params)).toEqual({
      genres: [],
      yearFrom: YEAR_ABS_MIN,
      yearTo: YEAR_ABS_MAX,
    });
  });
});

describe("withFilters", () => {
  it("omits defaults and preserves unrelated params", () => {
    const next = withFilters(new URLSearchParams("q=hello"), { ...DEFAULT_FILTERS });
    expect(next.get("q")).toBe("hello");
    expect(next.toString()).toBe("q=hello");
  });

  it("writes active filters as repeated genre params", () => {
    const next = withFilters(new URLSearchParams("q=hello"), {
      genres: ["Drama", "Comedy"],
      yearFrom: 1990,
      yearTo: 2010,
    });
    expect(next.getAll("genre")).toEqual(["Drama", "Comedy"]);
    expect(next.get("year_from")).toBe("1990");
    expect(next.get("year_to")).toBe("2010");
    expect(next.get("q")).toBe("hello");
  });

  it("replaces previously set filter params", () => {
    const next = withFilters(new URLSearchParams("genre=Horror&year_from=2000"), {
      ...DEFAULT_FILTERS,
      genres: ["Drama"],
    });
    expect(next.getAll("genre")).toEqual(["Drama"]);
    expect(next.get("year_from")).toBeNull();
  });
});
