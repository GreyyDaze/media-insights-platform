import type { ReactNode } from "react";

/** The interpretations the assistant made (semantic layer + model), shown so the
 * user can verify the question was understood the way they intended. */
export function AssumptionsList({ assumptions }: { assumptions: string[] }): ReactNode {
  if (assumptions.length === 0) return null;
  return (
    <div className="space-y-1.5 border-l border-border pl-3">
      <h4 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        Assumptions
      </h4>
      <ul className="space-y-1 text-xs text-muted-foreground">
        {assumptions.map((assumption) => (
          <li key={assumption}>{assumption}</li>
        ))}
      </ul>
    </div>
  );
}
