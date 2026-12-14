import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import {
  DEFAULT_FILTERS,
  DEFAULT_YEAR_FROM,
  toggleGenre,
  YEAR_MAX,
  type Filters,
} from "@/state/filters";
import { FilterBar } from "./FilterBar";

vi.mock("@/api/hooks", () => ({
  useCoverage: () => ({ data: { min_year: 1874, max_year: 2026 } }),
}));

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
    expect(trigger).toHaveTextContent(`${DEFAULT_YEAR_FROM} – ${YEAR_MAX}`);

    await userEvent.click(trigger);
    expect(screen.getByRole("dialog", { name: /release date range/i })).toBeInTheDocument();
  });

  it("lets both ends of the year range be changed on the calendar", async () => {
    render(<Harness />);
    const rangeTrigger = () =>
      screen.getByRole("button", { name: /^release year: \d+ to \d+$/i });
    const day = (scope: HTMLElement, iso: string) =>
      scope.querySelector(`[data-day="${iso}"] button`) as HTMLElement;

    await userEvent.click(rangeTrigger());
    const start = screen.getByRole("group", { name: "Start year" });
    const end = screen.getByRole("group", { name: "End year" });

    await userEvent.selectOptions(within(start).getByLabelText("Choose the Year"), "2010");
    await userEvent.click(day(start, "2010-01-05"));
    expect(rangeTrigger()).toHaveTextContent(`2010 – ${YEAR_MAX}`);

    await userEvent.selectOptions(within(end).getByLabelText("Choose the Year"), "2015");
    await userEvent.click(day(end, "2015-01-10"));
    expect(rangeTrigger()).toHaveTextContent("2010 – 2015");

    await userEvent.selectOptions(within(start).getByLabelText("Choose the Year"), "2014");
    await userEvent.click(day(start, "2014-01-05"));
    expect(rangeTrigger()).toHaveTextContent("2014 – 2015");

    expect(within(start).getByLabelText("Choose the Year")).toHaveValue("2014");
    expect(within(end).getByLabelText("Choose the Year")).toHaveValue("2015");
  }, 15_000);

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
