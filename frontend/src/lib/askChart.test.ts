import { describe, expect, it } from "vitest";

import { planChart } from "./askChart";

describe("planChart", () => {
  it("chooses a bar chart for a category + numeric result", () => {
    const plan = planChart(
      ["genre", "median_roi"],
      [
        ["Horror", 8.2],
        ["Thriller", 5.1],
      ],
    );
    expect(plan).toEqual({ kind: "bar", xKey: "genre", series: ["median_roi"] });
  });

  it("chooses a line chart when the x axis is temporal", () => {
    const plan = planChart(
      ["release_year", "median_roi"],
      [
        [2000, 1.5],
        [2001, 1.8],
      ],
    );
    expect(plan.kind).toBe("line");
    expect(plan.xKey).toBe("release_year");
  });

  it("falls back to a table when there is no category column", () => {
    const plan = planChart(
      ["a", "b"],
      [
        [1, 2],
        [3, 4],
      ],
    );
    expect(plan.kind).toBe("table");
  });

  it("returns none for an empty result", () => {
    expect(planChart(["genre"], []).kind).toBe("none");
  });
});
