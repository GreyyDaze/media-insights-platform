import type { ReactNode } from "react";

/** The interpretations the assistant made (semantic layer + model), shown so the
 * user can verify the question was understood the way they intended. */
export function AssumptionsList({ assumptions }: { assumptions: string[] }): ReactNode {
  if (assumptions.length === 0) return null;
  return (
    <div className="ask__assumptions">
      <h4 className="ask__assumptions-title">Assumptions</h4>
      <ul className="ask__assumptions-list">
        {assumptions.map((assumption) => (
          <li key={assumption}>{assumption}</li>
        ))}
      </ul>
    </div>
  );
}
