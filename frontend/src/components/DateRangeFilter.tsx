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

type Range = { from: Date; to?: Date };

/** Release-year range picker: click a start year, then an end year. */
export function DateRangeFilter({
  from,
  to,
  min,
  max,
  onChange,
}: DateRangeFilterProps): ReactNode {
  const [open, setOpen] = useState(false);
  const [pendingStart, setPendingStart] = useState<Date | null>(null);

  // While a new range is being drawn, show only its start so the existing
  // range doesn't swallow the second click.
  const selected: Range = pendingStart
    ? { from: pendingStart }
    : { from: new Date(from, 0, 1), to: new Date(to, 11, 31) };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setPendingStart(null);
      }}
    >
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
      <PopoverContent className="w-auto p-3" align="start" aria-label="Filter by release date range">
        <DayPicker
          mode="range"
          selected={selected}
          resetOnSelect
          onSelect={(next) => {
            if (!next?.from) {
              setPendingStart(null);
              return;
            }
            if (!next.to) {
              setPendingStart(next.from);
              return;
            }
            setPendingStart(null);
            const start = next.from.getFullYear();
            const end = next.to.getFullYear();
            onChange(Math.min(start, end), Math.max(start, end));
          }}
          numberOfMonths={1}
          captionLayout="dropdown"
          startMonth={new Date(min, 0, 1)}
          endMonth={new Date(max, 11, 31)}
          defaultMonth={new Date(from, 0, 1)}
          weekStartsOn={1}
        />
      </PopoverContent>
    </Popover>
  );
}
