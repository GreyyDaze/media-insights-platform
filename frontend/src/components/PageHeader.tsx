import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  subtitle: string;
}

/** Consistent page title block at the top of every route. */
export function PageHeader({ title, subtitle }: PageHeaderProps): ReactNode {
  return (
    <header className="space-y-1">
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      <p className="text-sm text-muted-foreground">{subtitle}</p>
    </header>
  );
}
