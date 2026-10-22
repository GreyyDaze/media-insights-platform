import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { DEFAULT_FILTERS, toggleGenre, type Filters } from "@/state/filters";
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
    expect(trigger).toHaveTextContent("1950 – 2024");

    await userEvent.click(trigger);
    expect(screen.getByRole("dialog", { name: /release date range/i })).toBeInTheDocument();
  });

  it("lets either end of the year range be changed", async () => {
    render(<Harness />);
    const rangeTrigger = () =>
      screen.getByRole("button", { name: /^release year: \d+ to \d+$/i });

    await userEvent.click(rangeTrigger());
    await userEvent.click(screen.getByLabelText("From year"));
    await userEvent.click(screen.getByRole("option", { name: /^2010$/ }));
    expect(rangeTrigger()).toHaveTextContent("2010 – 2024");

    await userEvent.click(screen.getByLabelText("To year"));
    await userEvent.click(screen.getByRole("option", { name: /^2015$/ }));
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
