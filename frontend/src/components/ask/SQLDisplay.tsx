import { useMemo, type ReactNode } from "react";

import { tokenizeSql } from "@/lib/highlight";

const TOKEN_CLASSES: Record<string, string> = {
  keyword: "text-sky-300",
  string: "text-emerald-300",
  number: "text-amber-300",
  comment: "text-zinc-500",
  default: "text-zinc-200",
};

/** Read-only, syntax-coloured view of the SQL that was executed. */
export function SQLDisplay({ sql }: { sql: string }): ReactNode {
  const tokens = useMemo(() => tokenizeSql(sql), [sql]);

  return (
    <figure className="space-y-1.5">
      <figcaption className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        SQL executed (read-only)
      </figcaption>
      <pre
        className="overflow-x-auto rounded-md bg-zinc-950 p-3 text-xs leading-relaxed"
        data-testid="sql-display"
      >
        <code>
          {tokens.map((token, index) => (
            <span key={index} className={TOKEN_CLASSES[token.type] ?? TOKEN_CLASSES.default}>
              {token.text}
            </span>
          ))}
        </code>
      </pre>
    </figure>
  );
}
