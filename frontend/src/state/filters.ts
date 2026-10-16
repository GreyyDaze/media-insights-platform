/** Cross-filter state shared by the sidebar and every chart/table. */

export interface Filters {
  genres: string[];
  yearFrom: number;
  yearTo: number;
}

export const YEAR_MIN = 1950;
export const YEAR_MAX = 2024;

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

/** Number of filters that differ from the defaults (drives the "Reset" badge). */
export function activeFilterCount(filters: Filters): number {
  let count = filters.genres.length;
  if (filters.yearFrom !== YEAR_MIN || filters.yearTo !== YEAR_MAX) count += 1;
  return count;
}
