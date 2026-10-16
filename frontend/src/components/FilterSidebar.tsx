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

/** Sticky filter toolbar; lifts changes up to `App` so every panel shares one state. */
export function FilterSidebar({ filters, onChange }: FilterSidebarProps): ReactNode {
  const activeCount = activeFilterCount(filters);
  const [yearDraft, setYearDraft] = useState({
    from: String(filters.yearFrom),
    to: String(filters.yearTo),
  });

  useEffect(() => {
    setYearDraft({ from: String(filters.yearFrom), to: String(filters.yearTo) });
  }, [filters.yearFrom, filters.yearTo]);

  const commitYears = () => {
    onChange(setYearRange(filters, Number(yearDraft.from), Number(yearDraft.to)));
  };

  const yearField = (key: "from" | "to", label: string) => (
    <label className="year-field">
      <span>{label}</span>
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
      <div className="filters__head">
        <h2 className="filters__title">Filters</h2>
        <button
          type="button"
          className="filters__reset"
          onClick={() => onChange(resetFilters())}
          disabled={activeCount === 0}
        >
          Reset{activeCount > 0 ? ` (${activeCount})` : ""}
        </button>
      </div>

      <fieldset className="filters__group filters__group--years">
        <legend>Release year</legend>
        <div className="filters__years">
          {yearField("from", "From")}
          {yearField("to", "To")}
        </div>
      </fieldset>

      <fieldset className="filters__group filters__group--genres">
        <legend>Genres</legend>
        <div className="filters__genres">
          {GENRES.map((genre) => (
            <label key={genre} className="chip">
              <input
                type="checkbox"
                className="chip__input"
                checked={filters.genres.includes(genre)}
                onChange={() => onChange(toggleGenre(filters, genre))}
              />
              <span className="chip__label">{genre}</span>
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
