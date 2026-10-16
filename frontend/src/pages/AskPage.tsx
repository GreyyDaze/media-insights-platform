import type { ReactNode } from "react";

import { AskAIPanel } from "@/components/ask/AskAIPanel";
import { PageHeader } from "@/components/PageHeader";

export function AskPage(): ReactNode {
  return (
    <>
      <PageHeader
        eyebrow="Ask AI"
        title="Ask the data"
        subtitle="Ask a question in plain English — the generated SQL is validated before it runs"
      />
      <AskAIPanel />
    </>
  );
}
