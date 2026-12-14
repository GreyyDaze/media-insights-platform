import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ConfidenceBadge } from "./ConfidenceBadge";

describe("ConfidenceBadge", () => {
  it("renders a labelled, colour-coded badge", () => {
    render(<ConfidenceBadge confidence="high" />);
    const badge = screen.getByRole("status");
    expect(badge).toHaveTextContent("Confidence: High");
    expect(badge).toHaveAttribute("data-confidence", "high");
    expect(badge).toHaveClass("text-emerald-700");
  });

  it("falls back to low for an unexpected runtime level", () => {
    // The API contract is typed, but a malformed payload must not crash the UI.
    render(<ConfidenceBadge confidence={"mystery" as unknown as "low"} />);
    const badge = screen.getByRole("status");
    expect(badge).toHaveClass("text-red-700");
    expect(badge).toHaveTextContent("Confidence: Low");
  });
});
