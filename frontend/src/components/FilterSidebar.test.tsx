import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { DEFAULT_FILTERS, toggleGenre, type Filters } from "@/state/filters";
import { FilterSidebar } from "./FilterSidebar";

function Harness(): React.ReactNode {
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  return <FilterSidebar filters={filters} onChange={setFilters} />;
}

describe("FilterSidebar", () => {
  it("emits a new filter state when a genre is toggled", async () => {
    const onChange = vi.fn();
    render(<FilterSidebar filters={DEFAULT_FILTERS} onChange={onChange} />);

    await userEvent.click(screen.getByLabelText("Drama"));
    expect(onChange).toHaveBeenCalledWith(toggleGenre(DEFAULT_FILTERS, "Drama"));
  });

  it("updates the year range as the user types", async () => {
    render(<Harness />);

    const from = screen.getByLabelText("From");
    await userEvent.clear(from);
    await userEvent.type(from, "2005");
    await userEvent.tab();
    expect(from).toHaveValue(2005);
  });

  it("resets filters via the reset button", async () => {
    const onChange = vi.fn();
    const active: Filters = { ...DEFAULT_FILTERS, genres: ["Horror"], yearFrom: 2000, yearTo: 2010 };
    render(<FilterSidebar filters={active} onChange={onChange} />);

    await userEvent.click(screen.getByRole("button", { name: /reset/i }));
    expect(onChange).toHaveBeenCalledWith(DEFAULT_FILTERS);
  });
});
