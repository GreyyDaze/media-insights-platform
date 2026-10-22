import { CalendarDays, ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface DateRangeFilterProps {
  from: number;
  to: number;
  min: number;
  max: number;
  onChange: (from: number, to: number) => void;
}

/** Release-year range picker with an independent select for each end. */
export function DateRangeFilter({
  from,
  to,
  min,
  max,
  onChange,
}: DateRangeFilterProps): ReactNode {
  const [open, setOpen] = useState(false);
  const years = Array.from({ length: max - min + 1 }, (_, index) => max - index);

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
      <PopoverContent className="w-56 p-3" align="start" aria-label="Filter by release date range">
        <div className="flex flex-col gap-2.5">
          <YearRow
            label="From"
            value={from}
            years={years}
            onValueChange={(year) => onChange(year, Math.max(year, to))}
          />
          <YearRow
            label="To"
            value={to}
            years={years}
            onValueChange={(year) => onChange(Math.min(from, year), year)}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}

function YearRow({
  label,
  value,
  years,
  onValueChange,
}: {
  label: string;
  value: number;
  years: readonly number[];
  onValueChange: (year: number) => void;
}): ReactNode {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm text-foreground/80">{label}</span>
      <Select value={String(value)} onValueChange={(next) => onValueChange(Number(next))}>
        <SelectTrigger size="sm" className="w-24" aria-label={`${label} year`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {years.map((year) => (
            <SelectItem key={year} value={String(year)}>
              {year}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
