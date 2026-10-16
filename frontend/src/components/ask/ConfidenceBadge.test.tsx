import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ConfidenceBadge } from "./ConfidenceBadge";

describe("ConfidenceBadge", () => {
  it("renders a labelled, colour-coded badge", () => {
    render(<ConfidenceBadge confidence="high" />);
    const badge = screen.getByRole("status");
    expect(badge).toHaveTextContent("Confidence: High");
    expect(badge).toHaveClass("badge--high");
  });

  it("falls back to low for an unknown level", () => {
    render(<ConfidenceBadge confidence="mystery" />);
    expect(screen.getByRole("status")).toHaveClass("badge--low");
  });
});
