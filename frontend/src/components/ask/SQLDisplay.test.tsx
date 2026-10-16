import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SQLDisplay } from "./SQLDisplay";

describe("SQLDisplay", () => {
  it("shows the SQL as read-only, highlighted code", () => {
    const { container } = render(<SQLDisplay sql="SELECT genre FROM mv_genre_roi" />);

    expect(screen.getByText("SQL executed (read-only)")).toBeInTheDocument();
    expect(screen.getByTestId("sql-display")).toHaveTextContent("SELECT genre FROM mv_genre_roi");
    expect(container.querySelector(".sql__token--keyword")).toHaveTextContent("SELECT");
  });
});
