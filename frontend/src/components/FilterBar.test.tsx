import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { DEFAULT_FILTERS, toggleGenre, YEAR_MAX, type Filters } from "@/state/filters";
import { FilterBar } from "./FilterBar";

function Harness(): React.ReactNode {
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  return <FilterBar filters={filters} onChange={setFilters} />;
}

describe("FilterBar", () => {
  it("emits a new filter state when a genre is toggled", async () => {
    const onChange = vi.fn();
    render(<FilterBar filters={DEFAULT_FILTERS} onChange={onChange} />);

    await userEvent.click(screen.getByRole("button", { name: /all genres/i }));
    await userEvent.click(screen.getByLabelText("Drama"));
    expect(onChange).toHaveBeenCalledWith(toggleGenre(DEFAULT_FILTERS, "Drama"));
  });

  it("narrows the genre options as the user searches", async () => {
    render(<Harness />);

    await userEvent.click(screen.getByRole("button", { name: /all genres/i }));
    await userEvent.type(screen.getByLabelText("Search genres"), "sci");
    expect(screen.getByLabelText("Science Fiction")).toBeInTheDocument();
    expect(screen.queryByLabelText("Comedy")).not.toBeInTheDocument();
  });

  it("opens the release-year range picker", async () => {
    render(<Harness />);

    const trigger = screen.getByRole("button", { name: /release year/i });
    expect(trigger).toHaveTextContent(`1950 – ${YEAR_MAX}`);

    await userEvent.click(trigger);
    expect(screen.getByRole("dialog", { name: /release date range/i })).toBeInTheDocument();
  });

  it("lets both ends of the year range be changed on the calendar", async () => {
    render(<Harness />);
    const rangeTrigger = () =>
      screen.getByRole("button", { name: /^release year: \d+ to \d+$/i });
    const day = (iso: string) =>
      document.querySelector(`[data-day="${iso}"] button`) as HTMLElement;

    await userEvent.click(rangeTrigger());
    await userEvent.selectOptions(screen.getByLabelText("Choose the Year"), "2010");
    await userEvent.click(day("2010-01-05"));
    await userEvent.selectOptions(screen.getByLabelText("Choose the Year"), "2015");
    await userEvent.click(day("2015-01-10"));

    expect(rangeTrigger()).toHaveTextContent("2010 – 2015");
  });

  it("shows removable tokens and clears everything", async () => {
    const onChange = vi.fn();
    const active: Filters = { ...DEFAULT_FILTERS, genres: ["Horror"], yearFrom: 2000, yearTo: 2010 };
    render(<FilterBar filters={active} onChange={onChange} />);

    await userEvent.click(screen.getByRole("button", { name: "Remove Horror" }));
    expect(onChange).toHaveBeenCalledWith({ ...active, genres: [] });

    await userEvent.click(screen.getByRole("button", { name: /clear all/i }));
    expect(onChange).toHaveBeenCalledWith(DEFAULT_FILTERS);
  });
});
