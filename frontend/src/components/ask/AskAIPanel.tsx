import { useState, type ReactNode } from "react";

import { useAsk } from "@/api/hooks";
import type { AskResponse } from "@/api/types";
import { errorMessage } from "@/lib/error";
import { ErrorState, LoadingState } from "../States";
import { ConfidenceBadge } from "./ConfidenceBadge";
import { QueryInput } from "./QueryInput";
import { ResultChart } from "./ResultChart";
import { SQLDisplay } from "./SQLDisplay";
import { SummaryText } from "./SummaryText";

const EXAMPLES = [
  "Which genres have the best ROI?",
  "How does genre market share change over time?",
  "What is the revenue seasonality by month?",
];

function AskResult({ result }: { result: AskResponse }): ReactNode {
  if (result.rejected) {
    return (
      <div className="ask__rejected" role="alert">
        <h3 className="ask__rejected-title">Query blocked by the safety validator</h3>
        <p className="ask__rejected-reason">
          {result.reason ?? "The generated SQL did not pass validation."}
        </p>
        {result.sql ? <SQLDisplay sql={result.sql} /> : null}
        <p className="ask__rejected-hint">Nothing was executed. Try rephrasing your question.</p>
      </div>
    );
  }

  return (
    <div className="ask__answer">
      <div className="ask__answer-head">
        <h3>AI answer</h3>
        <ConfidenceBadge confidence={result.confidence} />
      </div>
      {result.sql ? <SQLDisplay sql={result.sql} /> : null}
      <ResultChart columns={result.columns} rows={result.rows} />
      <SummaryText summary={result.summary} warnings={result.warnings} />
    </div>
  );
}

/** Natural-language question -> validated SQL -> chart + summary + confidence. */
export function AskAIPanel(): ReactNode {
  const ask = useAsk();
  const [question, setQuestion] = useState("");

  const submit = () => {
    const trimmed = question.trim();
    if (trimmed.length >= 3 && !ask.isPending) {
      ask.mutate(trimmed);
    }
  };

  return (
    <section className="card ask" aria-label="AI ask">
      <header className="ask__header">
        <div>
          <h2 className="card__title">AI Ask</h2>
          <p className="card__subtitle">
            Ask a question in plain English — the generated SQL is validated before it runs
          </p>
        </div>
      </header>

      <QueryInput value={question} onChange={setQuestion} onSubmit={submit} isPending={ask.isPending} />

      <div className="ask__examples">
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            className="ask__example"
            onClick={() => setQuestion(example)}
            disabled={ask.isPending}
          >
            {example}
          </button>
        ))}
      </div>

      <div className="ask__result">
        {ask.isPending ? <LoadingState label="Generating and validating SQL…" /> : null}
        {!ask.isPending && ask.error ? <ErrorState message={errorMessage(ask.error) ?? "Request failed."} /> : null}
        {!ask.isPending && ask.data ? <AskResult result={ask.data} /> : null}
      </div>

      <p className="ask__notice">
        Guardrails: SELECT-only, allow-listed tables/columns, enforced row limit, read-only
        transaction. This SQL is auto-generated — always verify results against source data.
      </p>
    </section>
  );
}
