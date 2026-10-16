import type { ReactNode } from "react";

import { useOverview } from "@/api/hooks";
import { KPIRow } from "@/components/KPIRow";
import { PageHeader } from "@/components/PageHeader";
import { errorMessage } from "@/lib/error";

export function OverviewPage(): ReactNode {
  const overview = useOverview();

  return (
    <>
      <PageHeader
        eyebrow="Overview"
        title="Media Insights Platform"
        subtitle="Headline figures across the catalogue, plus an AI assistant for ad-hoc questions"
      />
      <KPIRow
        overview={overview.data}
        isLoading={overview.isLoading}
        error={errorMessage(overview.error)}
      />
    </>
  );
}
