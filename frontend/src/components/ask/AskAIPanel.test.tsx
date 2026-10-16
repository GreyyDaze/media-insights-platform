import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AskResponse } from "@/api/types";

const hooks = vi.hoisted(() => ({ useAsk: vi.fn() }));
vi.mock("@/api/hooks", () => ({ useAsk: hooks.useAsk }));

import { AskAIPanel } from "./AskAIPanel";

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
  warnings: [],
  rejected: false,
  reason: null,
};

function mockAsk(overrides: Partial<ReturnType<typeof hooks.useAsk>> = {}) {
  hooks.useAsk.mockReturnValue({
    mutate: vi.fn(),
    isPending: false,
    error: null,
    data: undefined,
    reset: vi.fn(),
    ...overrides,
  });
}

describe("AskAIPanel", () => {
  beforeEach(() => {
    hooks.useAsk.mockReset();
  });

  it("renders SQL, a result chart, the summary and confidence for a valid answer", () => {
    mockAsk({ data: happy });
    render(<AskAIPanel />);

    expect(screen.getByText("AI answer")).toBeInTheDocument();
    expect(screen.getByTestId("sql-display")).toHaveTextContent("SELECT genre, median_roi");
    expect(screen.getByTestId("result-chart")).toHaveAttribute("data-chart-kind", "bar");
    expect(screen.getByText(/highest median ROI/)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Confidence: High");
  });

  it("shows a rejection state and executes nothing", () => {
    mockAsk({
      data: {
        ...happy,
        rejected: true,
        sql: "DROP TABLE titles",
        rows: [],
        row_count: 0,
        confidence: "low",
        summary: "",
        reason: "Only SELECT statements are allowed.",
      },
    });
    render(<AskAIPanel />);

    expect(screen.getByRole("alert")).toHaveTextContent("Query blocked");
    expect(screen.getByText("Only SELECT statements are allowed.")).toBeInTheDocument();
    expect(screen.queryByTestId("result-chart")).not.toBeInTheDocument();
  });

  it("shows an empty state when the query returns no rows", () => {
    mockAsk({ data: { ...happy, columns: ["genre"], rows: [], row_count: 0, confidence: "low" } });
    render(<AskAIPanel />);

    expect(screen.getByText(/returned no rows/i)).toBeInTheDocument();
  });

  it("submits the typed question", async () => {
    const mutate = vi.fn();
    mockAsk({ mutate });
    render(<AskAIPanel />);

    await userEvent.type(screen.getByLabelText(/ask a question/i), "top directors?");
    await userEvent.click(screen.getByRole("button", { name: "Ask" }));

    expect(mutate).toHaveBeenCalledWith("top directors?");
  });
});
