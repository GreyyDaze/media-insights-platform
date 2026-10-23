import { CalendarDays, ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";
import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

// The year dropdown scrolls a few years past the data on both sides so users
// can see what is unavailable. Both bounds move with the clock: the ceiling is
// derived from the current year, so a new year appears without code changes.
const NAV_FLOOR = new Date(1900, 0, 1);
const NAV_YEARS_AHEAD = 5;

function navCeiling(currentYear: number): Date {
  return new Date(currentYear + NAV_YEARS_AHEAD, 11, 31);
}

interface DateRangeFilterProps {
  from: number;
  to: number;
  min: number;
  max: number;
  onChange: (from: number, to: number) => void;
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
          <div role="group" aria-label="Start year">
            <p className="mb-1 px-1 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              From
            </p>
            <DayPicker
              mode="single"
              selected={new Date(from, 0, 1)}
              onSelect={(date) => {
                if (!date) return;
                const year = date.getFullYear();
                onChange(year, Math.max(year, to));
              }}
              disabled={{ before: new Date(min, 0, 1), after: new Date(to, 11, 31) }}
              numberOfMonths={1}
              captionLayout="dropdown"
              startMonth={NAV_FLOOR}
              endMonth={navCeiling(max)}
              defaultMonth={new Date(from, 0, 1)}
              weekStartsOn={1}
            />
          </div>
          <div role="group" aria-label="End year">
            <p className="mb-1 px-1 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              To
            </p>
            <DayPicker
              mode="single"
              selected={new Date(to, 0, 1)}
              onSelect={(date) => {
                if (!date) return;
                const year = date.getFullYear();
                onChange(Math.min(year, from), year);
              }}
              disabled={{
                before: new Date(from, 0, 1),
                after: new Date(max, 11, 31),
              }}
              numberOfMonths={1}
              captionLayout="dropdown"
              startMonth={NAV_FLOOR}
              endMonth={navCeiling(max)}
              defaultMonth={new Date(to, 0, 1)}
              weekStartsOn={1}
            />
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
