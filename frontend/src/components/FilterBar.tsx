import { useEffect, useRef, useState, type ReactNode } from "react";

import { Icon } from "@/components/Icon";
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

interface FilterBarProps {
  filters: Filters;
  onChange: (filters: Filters) => void;
}

/** Shared filter toolbar: a genre multiselect, a year range, and removable tokens. */
export function FilterBar({ filters, onChange }: FilterBarProps): ReactNode {
  const activeCount = activeFilterCount(filters);

  return (
    <section className="filterbar" aria-label="Filters">
      <div className="filterbar__row">
        <GenreSelect filters={filters} onChange={onChange} />
        <YearRange filters={filters} onChange={onChange} />
        <button
          type="button"
          className="filterbar__clear"
          onClick={() => onChange(resetFilters())}
          disabled={activeCount === 0}
        >
          Clear all{activeCount > 0 ? ` (${activeCount})` : ""}
        </button>
      </div>

      {activeCount > 0 ? (
        <ActiveTokens filters={filters} onChange={onChange} />
      ) : (
        <p className="filterbar__hint">Showing all titles — refine by genre or release year.</p>
      )}
    </section>
  );
}

function genreLabel(selected: readonly string[]): string {
  if (selected.length === 0) return "All genres";
  if (selected.length === 1) return selected[0];
  return `${selected.length} genres`;
}

function GenreSelect({ filters, onChange }: FilterBarProps): ReactNode {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  const needle = query.trim().toLowerCase();
  const options = needle ? GENRES.filter((genre) => genre.toLowerCase().includes(needle)) : GENRES;
  const count = filters.genres.length;

  return (
    <div className="genreselect" ref={rootRef}>
      <button
        type="button"
        className="genreselect__trigger"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((value) => !value)}
      >
        <span className="genreselect__text">{genreLabel(filters.genres)}</span>
        {count > 0 && <span className="genreselect__count">{count}</span>}
        <span className="genreselect__caret" aria-hidden="true">
          <Icon name="chevron" />
        </span>
      </button>

      {open && (
        <div className="genreselect__menu" role="dialog" aria-label="Filter by genre">
          <input
            type="search"
            className="genreselect__search"
            placeholder="Search genres"
            aria-label="Search genres"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <ul className="genreselect__list">
            {options.map((genre) => {
              const checked = filters.genres.includes(genre);
              return (
                <li key={genre}>
                  <label className="genreselect__option">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onChange(toggleGenre(filters, genre))}
                    />
                    <span className="genreselect__option-label">{genre}</span>
                    {checked && (
                      <span className="genreselect__option-check" aria-hidden="true">
                        <Icon name="check" />
                      </span>
                    )}
                  </label>
                </li>
              );
            })}
            {options.length === 0 && <li className="genreselect__empty">No genres match “{query}”.</li>}
          </ul>
          <div className="genreselect__footer">
            <button
              type="button"
              className="genreselect__action"
              onClick={() => onChange({ ...filters, genres: [...GENRES] })}
            >
              Select all
            </button>
            <button
              type="button"
              className="genreselect__action"
              onClick={() => onChange({ ...filters, genres: [] })}
              disabled={count === 0}
            >
              Clear
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function YearRange({ filters, onChange }: FilterBarProps): ReactNode {
  const [draft, setDraft] = useState({
    from: String(filters.yearFrom),
    to: String(filters.yearTo),
  });

  const filtersRef = useRef(filters);
  filtersRef.current = filters;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    setDraft({ from: String(filters.yearFrom), to: String(filters.yearTo) });
  }, [filters.yearFrom, filters.yearTo]);

  useEffect(() => {
    const from = Number(draft.from);
    const to = Number(draft.to);
    if (draft.from.trim() === "" || draft.to.trim() === "") return;
    if (!Number.isFinite(from) || !Number.isFinite(to)) return;
    if (from === filtersRef.current.yearFrom && to === filtersRef.current.yearTo) return;
    const timer = setTimeout(() => {
      onChangeRef.current(setYearRange(filtersRef.current, from, to));
    }, 400);
    return () => clearTimeout(timer);
  }, [draft]);

  const commit = () => {
    const from = Number(draft.from);
    const to = Number(draft.to);
    if (draft.from.trim() === "" || draft.to.trim() === "") return;
    if (!Number.isFinite(from) || !Number.isFinite(to)) return;
    onChange(setYearRange(filters, from, to));
  };

  const field = (key: "from" | "to", label: string) => (
    <input
      type="number"
      inputMode="numeric"
      className="yearrange__input"
      min={YEAR_MIN}
      max={YEAR_MAX}
      aria-label={`${label} year`}
      value={draft[key]}
      onChange={(event) => setDraft((prev) => ({ ...prev, [key]: event.target.value }))}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") commit();
      }}
    />
  );

  return (
    <div className="yearrange">
      <span className="yearrange__label">Release year</span>
      <div className="yearrange__fields">
        {field("from", "From")}
        <span className="yearrange__dash" aria-hidden="true">
          –
        </span>
        {field("to", "To")}
      </div>
    </div>
  );
}

function ActiveTokens({ filters, onChange }: FilterBarProps): ReactNode {
  const yearActive = filters.yearFrom !== YEAR_MIN || filters.yearTo !== YEAR_MAX;

  return (
    <div className="filterbar__active">
      <span className="filterbar__active-label">Active</span>
      {filters.genres.map((genre) => (
        <span key={genre} className="token">
          {genre}
          <button
            type="button"
            className="token__remove"
            aria-label={`Remove ${genre}`}
            onClick={() => onChange(toggleGenre(filters, genre))}
          >
            ×
          </button>
        </span>
      ))}
      {yearActive && (
        <span className="token">
          {filters.yearFrom}–{filters.yearTo}
          <button
            type="button"
            className="token__remove"
            aria-label="Remove release year filter"
            onClick={() => onChange(setYearRange(filters, YEAR_MIN, YEAR_MAX))}
          >
            ×
          </button>
        </span>
      )}
    </div>
  );
}
