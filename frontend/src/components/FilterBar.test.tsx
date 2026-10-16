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

  it("updates the year range as the user types", async () => {
    render(<Harness />);

    const from = screen.getByLabelText("From year");
    await userEvent.clear(from);
    await userEvent.type(from, "2005");
    await userEvent.tab();
    expect(from).toHaveValue(2005);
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
