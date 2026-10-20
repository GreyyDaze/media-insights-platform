import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AskResponse } from "@/api/types";

const hooks = vi.hoisted(() => ({ useAsk: vi.fn() }));
vi.mock("@/api/hooks", () => ({ useAsk: hooks.useAsk }));

import { AskAIPanel } from "./AskAIPanel";

function renderPanel() {
  return render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AskAIPanel />
    </MemoryRouter>,
  );
}

const happy: AskResponse = {
  question: "which genres have the best roi",
  sql: "SELECT genre, median_roi FROM mv_genre_roi ORDER BY median_roi DESC LIMIT 10",
  columns: ["genre", "median_roi"],
  rows: [
    ["Horror", 8.2],
    ["Thriller", 5.1],
  ],
  row_count: 2,
  summary: "Horror had the highest median ROI at 8.2×.",
  confidence: "high",
  assumptions: [],
  warnings: [],
  rejected: false,
  reason: null,
  source: "postgres",
};

function mockAsk(mutateAsync: ReturnType<typeof vi.fn>) {
  hooks.useAsk.mockReturnValue({
    mutateAsync,
    mutate: vi.fn(),
    isPending: false,
    error: null,
    data: undefined,
    reset: vi.fn(),
  });
  return mutateAsync;
}

async function ask(question: string) {
  await userEvent.type(screen.getByLabelText(/ask a question/i), question);
  await userEvent.click(screen.getByRole("button", { name: "Send" }));
}

describe("AskAIPanel", () => {
  beforeEach(() => {
    hooks.useAsk.mockReset();
  });

  it("renders SQL, a result chart, the summary and confidence for a valid answer", async () => {
    mockAsk(vi.fn().mockResolvedValue(happy));
    renderPanel();

    await ask("best roi genres");

    expect(await screen.findByTestId("sql-display")).toHaveTextContent("SELECT genre, median_roi");
    expect(screen.getByTestId("result-chart")).toHaveAttribute("data-chart-kind", "bar");
    expect(screen.getByText(/highest median ROI/)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Confidence: High");
  });

  it("renders the assumptions the assistant made", async () => {
    mockAsk(
      vi.fn().mockResolvedValue({
        ...happy,
        assumptions: ['Interpreted "best roi" as: highest revenue / NULLIF(budget, 0).'],
      }),
    );
    renderPanel();

    await ask("best roi genres");

    expect(await screen.findByText("Assumptions")).toBeInTheDocument();
    expect(screen.getByText(/highest revenue/)).toBeInTheDocument();
  });

  it("shows a rejection state and executes nothing", async () => {
    mockAsk(
      vi.fn().mockResolvedValue({
        ...happy,
        rejected: true,
        sql: "DROP TABLE titles",
        rows: [],
        row_count: 0,
        confidence: "low",
        summary: "",
        reason: "Only SELECT statements are allowed.",
      }),
    );
    renderPanel();

    await ask("drop the titles table");

    expect(await screen.findByRole("alert")).toHaveTextContent("Query blocked");
    expect(screen.getByText("Only SELECT statements are allowed.")).toBeInTheDocument();
    expect(screen.queryByTestId("result-chart")).not.toBeInTheDocument();
  });

  it("shows an empty state when the query returns no rows", async () => {
    mockAsk(
      vi.fn().mockResolvedValue({
        ...happy,
        columns: ["genre"],
        rows: [],
        row_count: 0,
        confidence: "low",
      }),
    );
    renderPanel();

    await ask("nothing here");

    expect(await screen.findByText(/returned no rows/i)).toBeInTheDocument();
  });

  it("adds the question to the thread and calls the API", async () => {
    const mutateAsync = mockAsk(vi.fn().mockResolvedValue(happy));
    renderPanel();

    await ask("top directors?");

    expect(mutateAsync).toHaveBeenCalledWith("top directors?");
    expect(screen.getByText("top directors?")).toBeInTheDocument();
  });

  it("shows an error state when the request fails", async () => {
    mockAsk(vi.fn().mockRejectedValue(new Error("boom")));
    renderPanel();

    await ask("anything at all");

    expect(await screen.findByRole("alert")).toHaveTextContent(/boom/i);
  });
});
