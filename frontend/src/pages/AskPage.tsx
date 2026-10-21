import type { ReactNode } from "react";

import { AskAIPanel } from "@/components/ask/AskAIPanel";
import { PageHeader } from "@/components/PageHeader";

export function AskPage(): ReactNode {
  return (
    <>
      <PageHeader
        eyebrow="Ask anything"
        title="Ask AI"
        subtitle="Ask a question in plain English — every answer shows how confident it is and what it assumed"
      />
      <AskAIPanel />
    </>
  );
}
