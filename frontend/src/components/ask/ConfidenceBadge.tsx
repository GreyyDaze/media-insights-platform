import type { ReactNode } from "react";

import type { Confidence } from "@/api/types";
import { cn } from "@/lib/utils";

interface ConfidenceMeta {
  label: string;
  className: string;
}

const LEVELS: Record<Confidence, ConfidenceMeta> = {
  high: {
    label: "High",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  medium: {
    label: "Medium",
    className: "border-amber-200 bg-amber-50 text-amber-700",
  },
  low: {
    label: "Low",
    className: "border-red-200 bg-red-50 text-red-700",
  },
};

/** Colour-coded trust signal for an AI answer. */
export function ConfidenceBadge({ confidence }: { confidence: Confidence }): ReactNode {
  const meta = LEVELS[confidence] ?? LEVELS.low;
  return (
    <span
      role="status"
      aria-label={`Confidence: ${meta.label}`}
      data-confidence={confidence.toLowerCase()}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium",
        meta.className,
      )}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      Confidence: {meta.label}
    </span>
  );
}
