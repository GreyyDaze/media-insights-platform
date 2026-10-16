import type { ReactNode } from "react";

interface ConfidenceMeta {
  label: string;
  className: string;
}

const LEVELS: Record<string, ConfidenceMeta> = {
  high: { label: "High", className: "badge--high" },
  medium: { label: "Medium", className: "badge--medium" },
  low: { label: "Low", className: "badge--low" },
};

const FALLBACK: ConfidenceMeta = { label: "Low", className: "badge--low" };

/** Colour-coded trust signal for an AI answer. */
export function ConfidenceBadge({ confidence }: { confidence: string }): ReactNode {
  const meta = LEVELS[confidence.toLowerCase()] ?? FALLBACK;
  return (
    <span className={`badge ${meta.className}`} role="status" aria-label={`Confidence: ${meta.label}`}>
      <span className="badge__dot" aria-hidden="true" />
      Confidence: {meta.label}
    </span>
  );
}
