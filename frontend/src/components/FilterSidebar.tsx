import { useEffect, useState, type ReactNode } from "react";

import {
  activeFilterCount,
  resetFilters,
  setYearRange,
  toggleGenre,
  GENRES,
  YEAR_MAX,
  YEAR_MIN,
  type Filters,
} from "@/state/filters";

interface FilterSidebarProps {
  filters: Filters;
  onChange: (filters: Filters) => void;
}

/** Controlled filter panel; lifts changes up to `App` so every panel shares one state. */
export function FilterSidebar({ filters, onChange }: FilterSidebarProps): ReactNode {
  const activeCount = activeFilterCount(filters);
  const [yearDraft, setYearDraft] = useState({
    from: String(filters.yearFrom),
    to: String(filters.yearTo),
  });

  // Keep the draft in sync when filters change from elsewhere (e.g. Reset).
  useEffect(() => {
    setYearDraft({ from: String(filters.yearFrom), to: String(filters.yearTo) });
  }, [filters.yearFrom, filters.yearTo]);

  const commitYears = () => {
    onChange(setYearRange(filters, Number(yearDraft.from), Number(yearDraft.to)));
  };

  const yearField = (key: "from" | "to", label: string) => (
    <label>
      {label}
      <input
        type="number"
        min={YEAR_MIN}
        max={YEAR_MAX}
        value={yearDraft[key]}
        onChange={(event) => setYearDraft((draft) => ({ ...draft, [key]: event.target.value }))}
        onBlur={commitYears}
        onKeyDown={(event) => {
          if (event.key === "Enter") commitYears();
        }}
      />
    </label>
  );

  return (
    <aside className="filters" aria-label="Filters">
      <div className="filters__header">
        <h2>Filters</h2>
        <button
          type="button"
          className="filters__reset"
          onClick={() => onChange(resetFilters())}
          disabled={activeCount === 0}
        >
          Reset{activeCount > 0 ? ` (${activeCount})` : ""}
        </button>
      </div>

      <fieldset className="filters__group">
        <legend>Release year</legend>
        <div className="filters__years">
          {yearField("from", "From")}
          {yearField("to", "To")}
        </div>
      </fieldset>

      <fieldset className="filters__group">
        <legend>Genres</legend>
        <div className="filters__genres">
          {GENRES.map((genre) => (
            <label key={genre} className="filters__genre">
              <input
                type="checkbox"
                checked={filters.genres.includes(genre)}
                onChange={() => onChange(toggleGenre(filters, genre))}
              />
              {genre}
            </label>
          ))}
        </div>
        <p className="filters__hint">
          {filters.genres.length === 0 ? "All genres" : `${filters.genres.length} selected`}
        </p>
      </fieldset>
    </aside>
  );
}
