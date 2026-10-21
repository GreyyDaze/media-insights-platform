import type { ReactNode } from "react";

import { useOverview } from "@/api/hooks";

/** Footer strip: how current the data is. */
export function Footer(): ReactNode {
  const overview = useOverview();
  const through = overview.data?.latest_release_year;

  return (
    <footer className="mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t pt-4 text-xs text-muted-foreground">
      <span>Media Insights Platform</span>
      <span>{through ? `Data through ${through}` : "Media data"}</span>
    </footer>
  );
}
