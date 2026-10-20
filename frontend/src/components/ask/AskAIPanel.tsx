import { useEffect, useRef, useState, type ReactNode } from "react";
import { Send, Sparkles } from "lucide-react";
import { useSearchParams } from "react-router-dom";

import { useAsk } from "@/api/hooks";
import type { AskResponse } from "@/api/types";
import { errorMessage } from "@/lib/error";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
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
      <div
        className="space-y-2 rounded-md border border-destructive/30 bg-destructive/5 p-3"
        role="alert"
      >
        <h3 className="text-sm font-semibold text-destructive">Query blocked</h3>
        <p className="text-sm text-destructive/90">
          {result.reason ?? "The generated SQL did not pass validation."}
        </p>
        {result.sql ? <SQLDisplay sql={result.sql} /> : null}
        <p className="text-xs text-muted-foreground">
          Nothing was executed. Try rephrasing your question.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <ConfidenceBadge confidence={result.confidence} />
        {result.source === "bigquery" ? (
          <span
            className="rounded-md border bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-secondary-foreground"
            title="Answered from the BigQuery warehouse"
          >
            warehouse
          </span>
        ) : null}
      </div>
      {result.sql ? <SQLDisplay sql={result.sql} /> : null}
      <ResultChart columns={result.columns} rows={result.rows} />
      <SummaryText summary={result.summary} warnings={result.warnings} />
      <AssumptionsList assumptions={result.assumptions} />
    </div>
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

  // Consume deep-linked questions from panel "Ask about this" chips, then drop the param.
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
    <section
      aria-label="AI chat"
      className="flex h-[68vh] min-h-[440px] flex-col overflow-hidden rounded-xl border bg-card shadow-sm"
    >
      <div
        className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6"
        role="log"
        aria-live="polite"
        aria-label="Conversation"
      >
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            <span className="flex size-10 items-center justify-center rounded-full bg-primary/10">
              <Sparkles className="size-5 text-primary" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <p className="text-sm font-semibold">Ask the data anything</p>
              <p className="text-xs text-muted-foreground">
                Questions are turned into validated, read-only SQL. Try one of these:
              </p>
            </div>
            <div className="flex max-w-md flex-wrap justify-center gap-2">
              {EXAMPLES.map((example) => (
                <Button
                  key={example}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-auto rounded-full px-3 py-1.5 text-xs font-normal"
                  onClick={() => setQuestion(example)}
                >
                  {example}
                </Button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((message) =>
            message.role === "user" ? (
              <div key={message.id} className="flex justify-end">
                <div className="max-w-[80%] rounded-2xl rounded-br-sm bg-primary px-4 py-2 text-sm text-primary-foreground">
                  {message.text}
                </div>
              </div>
            ) : (
              <div key={message.id} className="flex justify-start">
                <div className="max-w-[88%] space-y-3 rounded-2xl rounded-bl-sm border bg-background px-4 py-3 text-sm shadow-xs">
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
        className="flex items-end gap-2 border-t p-3"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <textarea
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
          className={cn(
            "border-input placeholder:text-muted-foreground flex min-h-9 w-full resize-none rounded-md border bg-transparent px-3 py-2 text-sm shadow-xs transition-[color,box-shadow] outline-none",
            "focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]",
            "disabled:cursor-not-allowed disabled:opacity-50",
          )}
        />
        <Button type="submit" size="sm" disabled={!canSend} className="h-9 shrink-0">
          <Send className="size-3.5" aria-hidden="true" />
          {pending ? "Asking…" : "Send"}
        </Button>
      </form>

      <p className="border-t px-4 py-2.5 text-[11px] text-muted-foreground">
        Guardrails: SELECT-only, allow-listed tables/columns, enforced row limit, read-only
        transaction. This SQL is auto-generated — always verify results against source data.
      </p>
    </section>
  );
}
