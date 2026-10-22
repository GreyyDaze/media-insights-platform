/** Cross-filter state shared by the sidebar and every chart/table. */

export interface Filters {
  genres: string[];
  yearFrom: number;
  yearTo: number;
}

export const YEAR_MIN = 1950;
/** Release years run through the current year; the TMDB sync keeps data fresh. */
export const YEAR_MAX = new Date().getFullYear();

export const DEFAULT_FILTERS: Filters = {
  genres: [],
  yearFrom: YEAR_MIN,
  yearTo: YEAR_MAX,
};

/** TMDB genre names present in the dataset. */
export const GENRES: readonly string[] = [
  "Action",
  "Adventure",
  "Animation",
  "Comedy",
  "Crime",
  "Documentary",
  "Drama",
  "Family",
  "Fantasy",
  "History",
  "Horror",
  "Music",
  "Mystery",
  "Romance",
  "Science Fiction",
  "Thriller",
  "TV Movie",
  "War",
  "Western",
];

export function toggleGenre(filters: Filters, genre: string): Filters {
  const selected = filters.genres.includes(genre)
    ? filters.genres.filter((item) => item !== genre)
    : [...filters.genres, genre];
  return { ...filters, genres: selected };
}

export function setYearRange(filters: Filters, from: number, to: number): Filters {
  const clamped = (value: number) =>
    Math.min(YEAR_MAX, Math.max(YEAR_MIN, Number.isFinite(value) ? value : YEAR_MIN));
  const low = Math.min(clamped(from), clamped(to));
  const high = Math.max(clamped(from), clamped(to));
  return { ...filters, yearFrom: low, yearTo: high };
}

export function resetFilters(): Filters {
  return { ...DEFAULT_FILTERS };
}

function parseYear(value: string | null): number | null {
  if (value === null || value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Read filters from shareable query params, ignoring unknown/invalid values. */
export function filtersFromParams(params: URLSearchParams): Filters {
  const genres = params
    .getAll("genre")
    .filter((genre) => GENRES.includes(genre))
    .filter((genre, index, all) => all.indexOf(genre) === index);

  const from = parseYear(params.get("year_from"));
  const to = parseYear(params.get("year_to"));
  const years =
    from === null && to === null
      ? { yearFrom: YEAR_MIN, yearTo: YEAR_MAX }
      : setYearRange(DEFAULT_FILTERS, from ?? YEAR_MIN, to ?? YEAR_MAX);

  return { ...DEFAULT_FILTERS, ...years, genres };
}

/**
 * Merge filters into existing params, preserving unrelated keys (e.g. `q` on
 * the Ask page). Default values are omitted so URLs stay short.
 */
export function withFilters(params: URLSearchParams, filters: Filters): URLSearchParams {
  const next = new URLSearchParams(params);
  next.delete("genre");
  next.delete("year_from");
  next.delete("year_to");
  for (const genre of filters.genres) next.append("genre", genre);
  if (filters.yearFrom !== YEAR_MIN) next.set("year_from", String(filters.yearFrom));
  if (filters.yearTo !== YEAR_MAX) next.set("year_to", String(filters.yearTo));
  return next;
}

/** Number of filters that differ from the defaults (drives the "Reset" badge). */
export function activeFilterCount(filters: Filters): number {
  let count = filters.genres.length;
  if (filters.yearFrom !== YEAR_MIN || filters.yearTo !== YEAR_MAX) count += 1;
  return count;
}
