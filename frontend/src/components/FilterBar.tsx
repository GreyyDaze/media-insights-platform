import { ChevronDown, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { useCoverage } from "@/api/hooks";
import { DateRangeFilter } from "@/components/DateRangeFilter";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  activeFilterCount,
  DEFAULT_FILTERS,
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
  const coverage = useCoverage();
  // The floor follows the warehouse; the ceiling is the current release year.
  const floor = coverage.data?.min_year ?? YEAR_MIN;

  return (
    <section aria-label="Filters" className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <GenreSelect filters={filters} onChange={onChange} />
        <DateRangeFilter
          from={filters.yearFrom}
          to={filters.yearTo}
          min={floor}
          max={YEAR_MAX}
          onChange={(from, to) => onChange(setYearRange(filters, from, to, floor, YEAR_MAX))}
        />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-muted-foreground"
          onClick={() => onChange(resetFilters())}
          disabled={activeCount === 0}
        >
          Clear all{activeCount > 0 ? ` (${activeCount})` : ""}
        </Button>
      </div>

      {activeCount > 0 ? (
        <ActiveTokens filters={filters} onChange={onChange} />
      ) : (
        <p className="text-xs text-muted-foreground">
          Showing {filters.yearFrom}–{filters.yearTo} releases — refine by genre or year.
        </p>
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
  const count = filters.genres.length;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm" aria-haspopup="dialog">
          <span>{genreLabel(filters.genres)}</span>
          {count > 0 && (
            <span className="rounded bg-secondary px-1.5 py-0.5 text-xs font-medium text-secondary-foreground">
              {count}
            </span>
          )}
          <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-0" align="start">
        <Command>
          <CommandInput placeholder="Search genres" aria-label="Search genres" />
          <CommandList>
            <CommandEmpty>No genres match.</CommandEmpty>
            <CommandGroup>
              {GENRES.map((genre) => (
                <CommandItem
                  key={genre}
                  value={genre}
                  onSelect={() => {
                    onChange(toggleGenre(filters, genre));
                  }}
                  className="justify-start gap-2"
                >
                  <label className="flex cursor-pointer items-center gap-2">
                    <Checkbox
                      checked={filters.genres.includes(genre)}
                      onCheckedChange={() => onChange(toggleGenre(filters, genre))}
                      aria-label={genre}
                      onClick={(event) => event.stopPropagation()}
                    />
                    <span>{genre}</span>
                  </label>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
        <div className="flex items-center justify-between border-t p-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChange({ ...filters, genres: [...GENRES] })}
          >
            Select all
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={count === 0}
            onClick={() => onChange({ ...filters, genres: [] })}
          >
            Clear
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function ActiveTokens({ filters, onChange }: FilterBarProps): ReactNode {
  const yearActive =
    filters.yearFrom !== DEFAULT_FILTERS.yearFrom || filters.yearTo !== DEFAULT_FILTERS.yearTo;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">Active</span>
      {filters.genres.map((genre) => (
        <span
          key={genre}
          className="token inline-flex h-6 items-center gap-1 rounded-md border-border/70 bg-secondary/70 pr-1 pl-2 text-xs font-medium text-secondary-foreground"
        >
          {genre}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Remove ${genre}`}
            className="size-5 rounded-sm hover:bg-secondary"
            onClick={() => onChange(toggleGenre(filters, genre))}
          >
            <X className="size-3" />
          </Button>
        </span>
      ))}
      {yearActive && (
        <span className="token inline-flex h-6 items-center gap-1 rounded-md border-border/70 bg-secondary/70 pr-1 pl-2 text-xs font-medium text-secondary-foreground">
          {filters.yearFrom}–{filters.yearTo}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Remove release year filter"
            className="size-5 rounded-sm hover:bg-secondary"
            onClick={() =>
              onChange({ ...filters, yearFrom: DEFAULT_FILTERS.yearFrom, yearTo: DEFAULT_FILTERS.yearTo })
            }
          >
            <X className="size-3" />
          </Button>
        </span>
      )}
    </div>
  );
}
