import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LazySection } from "./LazySection";

type Trigger = (entries: Array<{ isIntersecting: boolean }>) => void;
let trigger: Trigger | null = null;

class MockIntersectionObserver {
  constructor(callback: IntersectionObserverCallback) {
    trigger = (entries) =>
      callback(entries as IntersectionObserverEntry[], this as unknown as IntersectionObserver);
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

describe("LazySection", () => {
  beforeEach(() => {
    vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    trigger = null;
  });

  it("mounts children only after intersecting", () => {
    render(
      <LazySection>
        <div>chart body</div>
      </LazySection>,
    );

    expect(screen.queryByText("chart body")).not.toBeInTheDocument();

    act(() => trigger?.([{ isIntersecting: true }]));

    expect(screen.getByText("chart body")).toBeInTheDocument();
  });

  it("stays hidden when not intersecting", () => {
    render(
      <LazySection>
        <div>below the fold</div>
      </LazySection>,
    );

    act(() => trigger?.([{ isIntersecting: false }]));
    expect(screen.queryByText("below the fold")).not.toBeInTheDocument();
  });
});
