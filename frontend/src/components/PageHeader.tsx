import type { ReactNode } from "react";

interface PageHeaderProps {
  eyebrow: string;
  title: string;
  subtitle: string;
}

/** Consistent page title block at the top of every route. */
export function PageHeader({ eyebrow, title, subtitle }: PageHeaderProps): ReactNode {
  return (
    <header className="page-head">
      <p className="page-head__eyebrow">{eyebrow}</p>
      <h1 className="page-head__title">{title}</h1>
      <p className="page-head__subtitle">{subtitle}</p>
    </header>
  );
}
