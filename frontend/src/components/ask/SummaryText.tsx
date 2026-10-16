import type { ReactNode } from "react";

interface SummaryTextProps {
  summary: string;
  warnings?: string[];
}

/** Grounded natural-language summary plus any validator warnings. */
export function SummaryText({ summary, warnings = [] }: SummaryTextProps): ReactNode {
  return (
    <div className="summary">
      <p className="summary__text">{summary}</p>
      {warnings.length > 0 ? (
        <ul className="summary__warnings">
          {warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
