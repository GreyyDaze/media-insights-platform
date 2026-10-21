import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  subtitle: string;
  /** Small tracked-out label above the title, matching the Overview masthead. */
  eyebrow?: string;
}

/** Consistent page title block at the top of every route. */
export function PageHeader({ title, subtitle, eyebrow }: PageHeaderProps): ReactNode {
  return (
    <header>
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <h1
        className={
          eyebrow
            ? "mt-1.5 text-[26px] font-semibold tracking-[-0.02em]"
            : "text-[26px] font-semibold tracking-[-0.02em]"
        }
      >
        {title}
      </h1>
      <p className="mt-1.5 max-w-[64ch] text-[13px] leading-relaxed text-muted-foreground">
        {subtitle}
      </p>
    </header>
  );
}
