import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";

import { useAsk } from "@/api/hooks";
import type { AskResponse } from "@/api/types";
import { errorMessage } from "@/lib/error";
import { ErrorState, LoadingState } from "../States";
import { AssumptionsList } from "./AssumptionsList";
import { ConfidenceBadge } from "./ConfidenceBadge";
import { ResultChart } from "./ResultChart";
import { SQLDisplay } from "./SQLDisplay";
import { SummaryText } from "./SummaryText";

const EXAMPLES = [
  "Which genres have the best ROI?",
  "How does genre market share change over time?",
  "What is the revenue seasonality by month?",
];

const MIN_LENGTH = 3;
const MAX_QUESTION_LENGTH = 500;

type Message =
  | { id: number; role: "user"; text: string }
  | { id: number; role: "assistant"; pending: boolean; result?: AskResponse; error?: string };

function AssistantAnswer({ result }: { result: AskResponse }): ReactNode {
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
    <>
      <div className="chat-bubble__head">
        <ConfidenceBadge confidence={result.confidence} />
        {result.source === "bigquery" ? (
          <span className="ask__source" title="Answered from the BigQuery warehouse">
            warehouse
          </span>
        ) : null}
      </div>
      {result.sql ? <SQLDisplay sql={result.sql} /> : null}
      <ResultChart columns={result.columns} rows={result.rows} />
      <SummaryText summary={result.summary} warnings={result.warnings} />
      <AssumptionsList assumptions={result.assumptions} />
    </>
  );
}

/** Natural-language question -> validated SQL -> chart + summary, as a chat thread. */
export function AskAIPanel(): ReactNode {
  const ask = useAsk();
  const [searchParams, setSearchParams] = useSearchParams();
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState(() => searchParams.get("q") ?? "");
  const idRef = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);

  // Consume deep-linked questions from panel "Ask AI" chips, then drop the param.
  useEffect(() => {
    const preset = searchParams.get("q");
    if (!preset) return;
    setQuestion(preset);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("q");
        return next;
      },
      { replace: true },
    );
  }, [searchParams, setSearchParams]);

  const pending = messages.some((message) => message.role === "assistant" && message.pending);
  const canSend = question.trim().length >= MIN_LENGTH && !pending;

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: "end" });
  }, [messages]);

  const submit = async () => {
    const trimmed = question.trim();
    if (trimmed.length < MIN_LENGTH || pending) return;

    const userId = ++idRef.current;
    const assistantId = ++idRef.current;
    setMessages((prev) => [
      ...prev,
      { id: userId, role: "user", text: trimmed },
      { id: assistantId, role: "assistant", pending: true },
    ]);
    setQuestion("");

    try {
      const result = await ask.mutateAsync(trimmed);
      setMessages((prev) =>
        prev.map((message) =>
          message.id === assistantId
            ? { id: assistantId, role: "assistant", pending: false, result }
            : message,
        ),
      );
    } catch (error) {
      setMessages((prev) =>
        prev.map((message) =>
          message.id === assistantId
            ? {
                id: assistantId,
                role: "assistant",
                pending: false,
                error: errorMessage(error) ?? "Request failed.",
              }
            : message,
        ),
      );
    }
  };

  return (
    <section className="card chat" aria-label="AI chat">
      <header className="chat__header">
        <h2 className="card__title">AI Ask</h2>
        <p className="card__subtitle">
          Ask a question in plain English — the generated SQL is validated before it runs
        </p>
      </header>

      <div className="chat__thread" role="log" aria-live="polite" aria-label="Conversation">
        {messages.length === 0 ? (
          <div className="chat__empty">
            <p className="chat__empty-title">Ask the data anything</p>
            <p className="chat__empty-hint">
              Questions are turned into validated, read-only SQL. Try one of these:
            </p>
            <div className="chat__examples">
              {EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  className="chat__example"
                  onClick={() => setQuestion(example)}
                >
                  {example}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((message) =>
            message.role === "user" ? (
              <div key={message.id} className="chat-msg chat-msg--user">
                <div className="chat-bubble chat-bubble--user">{message.text}</div>
              </div>
            ) : (
              <div key={message.id} className="chat-msg chat-msg--assistant">
                <span className="chat-avatar" aria-hidden="true">
                  AI
                </span>
                <div className="chat-bubble chat-bubble--assistant">
                  {message.pending ? (
                    <LoadingState label="Generating and validating SQL…" />
                  ) : message.error ? (
                    <ErrorState message={message.error} />
                  ) : message.result ? (
                    <AssistantAnswer result={message.result} />
                  ) : null}
                </div>
              </div>
            ),
          )
        )}
        <div ref={endRef} />
      </div>

      <form
        className="chat__composer"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <textarea
          className="chat__input"
          aria-label="Ask a question about the data"
          placeholder="Ask a question about the data…"
          rows={1}
          maxLength={MAX_QUESTION_LENGTH}
          value={question}
          disabled={pending}
          onChange={(event) => setQuestion(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              if (canSend) void submit();
            }
          }}
        />
        <button type="submit" className="chat__send" disabled={!canSend}>
          {pending ? "Asking…" : "Send"}
        </button>
      </form>

      <p className="chat__notice">
        Guardrails: SELECT-only, allow-listed tables/columns, enforced row limit, read-only
        transaction. This SQL is auto-generated — always verify results against source data.
      </p>
    </section>
  );
}
