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

/** Release-year range picker backed by react-day-picker. */
export function DateRangeFilter({
  from,
  to,
  min,
  max,
  onChange,
}: DateRangeFilterProps): ReactNode {
  const [open, setOpen] = useState(false);

  const selected: Range = { from: new Date(from, 0, 1), to: new Date(to, 11, 31) };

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
      <PopoverContent className="w-auto p-3" align="start" aria-label="Filter by release date range">
        <DayPicker
          mode="range"
          selected={selected}
          onSelect={(next) => {
            if (!next?.from) return;
            const start = next.from.getFullYear();
            const end = (next.to ?? next.from).getFullYear();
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
