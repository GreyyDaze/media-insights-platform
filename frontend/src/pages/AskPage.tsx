import type { ReactNode } from "react";

import { AskAIPanel } from "@/components/ask/AskAIPanel";
import { PageHeader } from "@/components/PageHeader";

export function AskPage(): ReactNode {
  return (
    <>
      <PageHeader
        title="Ask AI"
        subtitle="Ask a question in plain English — the generated SQL is validated before it runs"
      />
      <AskAIPanel />
    </>
  );
}
