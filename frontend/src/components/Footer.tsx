import type { ReactNode } from "react";

import { useHealth, useOverview } from "@/api/hooks";

/** Footer strip: how current the data is, which API build, and where it runs. */
export function Footer(): ReactNode {
  const overview = useOverview();
  const health = useHealth();
  const through = overview.data?.latest_release_year;

  return (
    <footer className="mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t pt-4 text-xs text-muted-foreground">
      <span>Media Insights Platform</span>
      <span>
        {through ? `Catalogue through ${through}` : "Entertainment catalogue"}
        {health.data ? ` · API v${health.data.version}` : ""}
        {" · "}
        Postgres serving layer + BigQuery warehouse
      </span>
    </footer>
  );
}
