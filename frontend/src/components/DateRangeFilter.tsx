import { useEffect, useRef, useState, type ReactNode } from "react";
import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";

import { Icon } from "@/components/Icon";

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

  const selected: Range = { from: new Date(from, 0, 1), to: new Date(to, 11, 31) };

  return (
    <div className="daterange" ref={rootRef}>
      <span className="daterange__label">Release year</span>
      <button
        type="button"
        className="daterange__trigger"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Release year: ${from} to ${to}`}
        onClick={() => setOpen((value) => !value)}
      >
        <span>
          {from} – {to}
        </span>
        <span className="daterange__caret" aria-hidden="true">
          <Icon name="chevron" />
        </span>
      </button>

      {open && (
        <div className="daterange__menu" role="dialog" aria-label="Filter by release date range">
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
        </div>
      )}
    </div>
  );
}
