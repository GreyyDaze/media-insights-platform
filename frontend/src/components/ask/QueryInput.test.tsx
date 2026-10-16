import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { QueryInput } from "./QueryInput";

describe("QueryInput", () => {
  it("disables submit until the question is long enough", async () => {
    const onSubmit = vi.fn();
    render(<QueryInput value="" onChange={vi.fn()} onSubmit={onSubmit} isPending={false} />);

    const submit = screen.getByRole("button", { name: "Ask" });
    expect(submit).toBeDisabled();
  });

  it("submits via the button", async () => {
    const onSubmit = vi.fn();
    render(
      <QueryInput
        value="best roi genres"
        onChange={vi.fn()}
        onSubmit={onSubmit}
        isPending={false}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Ask" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("submits on Enter", async () => {
    const onSubmit = vi.fn();
    render(
      <QueryInput
        value="best roi genres"
        onChange={vi.fn()}
        onSubmit={onSubmit}
        isPending={false}
      />,
    );

    await userEvent.type(screen.getByLabelText(/ask a question/i), "{Enter}");
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
