import { TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

interface SummaryTextProps {
  summary: string;
  warnings?: string[];
}

/** Grounded natural-language summary plus any validator warnings. */
export function SummaryText({ summary, warnings = [] }: SummaryTextProps): ReactNode {
  return (
    <div className="space-y-2">
      <p className="text-sm leading-relaxed">{summary}</p>
      {warnings.length > 0 ? (
        <ul className="space-y-1">
          {warnings.map((warning) => (
            <li
              key={warning}
              className="flex items-start gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800"
            >
              <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden="true" />
              {warning}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
