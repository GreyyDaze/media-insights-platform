import type { ReactNode } from "react";

export function LoadingState({ label = "Loading…" }: { label?: string }): ReactNode {
  return (
    <div className="state state--loading" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      {label}
    </div>
  );
}

export function ErrorState({ message }: { message: string }): ReactNode {
  return (
    <div className="state state--error" role="alert">
      {message}
    </div>
  );
}

export function EmptyState({ label = "No data for the selected filters." }: { label?: string }): ReactNode {
  return <div className="state state--empty">{label}</div>;
}
