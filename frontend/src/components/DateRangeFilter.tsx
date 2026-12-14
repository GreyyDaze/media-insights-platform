import { CalendarDays, ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";
import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface DateRangeFilterProps {
  from: number;
  to: number;
  min: number;
  max: number;
  onChange: (from: number, to: number) => void;
}

interface YearPickerProps {
  label: string;
  selected: number;
  min: number;
  max: number;
  onPick: (year: number) => void;
}

/** One calendar for one end of the range. */
function YearPicker({ label, selected, min, max, onPick }: YearPickerProps): ReactNode {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-1 px-1 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
        {label}
      </p>
      <DayPicker
        mode="single"
        selected={new Date(selected, 0, 1)}
        onSelect={(date) => {
          if (date) onPick(date.getFullYear());
        }}
        numberOfMonths={1}
        captionLayout="dropdown"
        startMonth={new Date(min, 0, 1)}
        endMonth={new Date(max, 11, 31)}
        defaultMonth={new Date(selected, 0, 1)}
        weekStartsOn={1}
      />
    </div>
  );
}

/** Release-year range picker with an independent calendar for each end. */
export function DateRangeFilter({
  from,
  to,
  min,
  max,
  onChange,
}: DateRangeFilterProps): ReactNode {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-haspopup="dialog"
          aria-label={`Release year: ${from} to ${to}`}
        >
          <CalendarDays className="size-3.5 text-muted-foreground" aria-hidden="true" />
          <span>
            {from} – {to}
          </span>
          <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="max-h-[calc(100vh-2rem)] w-auto overflow-y-auto p-3"
        align="start"
        aria-label="Filter by release date range"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <YearPicker
            label="Start year"
            selected={from}
            min={min}
            max={max}
            // Clamp to the other end instead of dragging it along.
            onPick={(year) => onChange(Math.min(year, to), to)}
          />
          <YearPicker
            label="End year"
            selected={to}
            min={min}
            max={max}
            onPick={(year) => onChange(from, Math.max(year, from))}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}
