import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import type { DataSet } from "@/api/types";
import { TitlesTable } from "./TitlesTable";

function renderTable(dataset: DataSet | undefined) {
  return render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <TitlesTable dataset={dataset} />
    </MemoryRouter>,
  );
}

const dataset: DataSet = {
  columns: [
    "genre",
    "title_id",
    "title",
    "release_year",
    "rating",
    "vote_count",
    "rank_in_genre",
    "global_rank",
  ],
  rows: [
    ["Drama", 1, "Alpha", 2000, 7, 1000, 2, 2],
    ["Comedy", 2, "Bravo", 2001, 9, 2000, 1, 1],
    ["Horror", 3, "Charlie", 2002, 5, 500, 3, 3],
  ],
  row_count: 3,
};

function bodyRows(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll("tbody tr")).map(
    (row) => row.querySelector('[data-key="title"]')?.textContent ?? "",
  );
}

describe("TitlesTable", () => {
  it("renders rows sorted by latest year by default", () => {
    const { container } = renderTable(dataset);
    expect(screen.getByText("Top titles")).toBeInTheDocument();
    expect(bodyRows(container)).toEqual(["Charlie", "Bravo", "Alpha"]);
    const header = screen.getByRole("columnheader", { name: /year/i });
    expect(header).toHaveAttribute("aria-sort", "descending");
  });

  it("re-sorts when a column header is clicked", async () => {
    const { container } = renderTable(dataset);
    const header = screen.getByRole("columnheader", { name: /rating/i });

    await userEvent.click(screen.getByRole("button", { name: /rating/i }));

    expect(bodyRows(container)).toEqual(["Charlie", "Alpha", "Bravo"]);
    expect(header).toHaveAttribute("aria-sort", "ascending");
  });

  it("renders an empty state without rows", () => {
    renderTable({ columns: [], rows: [], row_count: 0 });
    const empty = screen.getByText(/no data/i);
    expect(empty).toBeInTheDocument();
  });
});
