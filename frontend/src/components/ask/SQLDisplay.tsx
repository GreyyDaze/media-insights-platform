import { useMemo, type ReactNode } from "react";

import { tokenizeSql } from "@/lib/highlight";

/** Read-only, syntax-coloured view of the SQL that was executed. */
export function SQLDisplay({ sql }: { sql: string }): ReactNode {
  const tokens = useMemo(() => tokenizeSql(sql), [sql]);

  return (
    <figure className="sql">
      <figcaption className="sql__caption">SQL executed (read-only)</figcaption>
      <pre className="sql__code" data-testid="sql-display">
        <code>
          {tokens.map((token, index) => (
            <span key={index} className={`sql__token sql__token--${token.type}`}>
              {token.text}
            </span>
          ))}
        </code>
      </pre>
    </figure>
  );
}
