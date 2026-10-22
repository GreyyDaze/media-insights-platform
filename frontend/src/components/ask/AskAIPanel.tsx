import { ArrowUp, ChevronDown, Database, Loader2, Sparkles } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";

import { useAsk } from "@/api/hooks";
import type { AskResponse } from "@/api/types";
import { errorMessage } from "@/lib/error";
import { cn } from "@/lib/utils";
import { ErrorState } from "../States";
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
      <div role="alert" className="space-y-2">
        <p className="text-sm font-semibold text-destructive">Query blocked</p>
        <p className="text-sm leading-relaxed text-foreground/80">
          {result.reason ?? "That question couldn't be turned into a safe query."}
        </p>
        {result.sql ? <SQLDisplay sql={result.sql} /> : null}
        <p className="text-xs text-muted-foreground">Nothing ran. Try asking another way.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <ConfidenceBadge confidence={result.confidence} />
        {result.source === "bigquery" ? (
          <span
            className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground"
            title="Answered from the full data warehouse"
          >
            full data
          </span>
        ) : null}
      </div>
      <SummaryText summary={result.summary} warnings={result.warnings} />
      <ResultChart columns={result.columns} rows={result.rows} />
      <AssumptionsList assumptions={result.assumptions} />
      {result.sql ? (
        <details className="group">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors duration-200 hover:text-foreground [&::-webkit-details-marker]:hidden">
            <Database className="size-3.5" aria-hidden="true" />
            How this answer was calculated
            <ChevronDown
              className="size-3.5 transition-transform duration-200 group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <div className="mt-2">
            <SQLDisplay sql={result.sql} />
          </div>
        </details>
      ) : null}
    </div>
  );
}

function EmptyState({ onPick }: { onPick: (question: string) => void }): ReactNode {
  return (
    <div className="mx-auto flex h-full w-full max-w-[720px] flex-col items-center justify-center px-2 text-center">
      <Sparkles className="size-5 text-primary" aria-hidden="true" />
      <h2 className="mt-4 text-lg font-semibold tracking-[-0.01em]">Ask anything about the data</h2>
      <p className="mt-2 max-w-[46ch] text-[13px] leading-relaxed text-muted-foreground">
        Ask in plain English — you'll get a clear answer with the numbers behind it, plus what the
        assistant assumed while reading your question.
      </p>
      <div className="mt-8 w-full max-w-[440px] border-t border-border/70 text-left">
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => onPick(example)}
            className="group flex w-full items-center justify-between gap-3 border-b border-border/70 py-3.5 text-left transition-colors duration-200 hover:text-foreground"
          >
            <span className="text-[13px] text-muted-foreground group-hover:text-foreground">
              {example}
            </span>
            <ArrowUp className="size-3.5 rotate-45 text-muted-foreground/60" aria-hidden="true" />
          </button>
        ))}
      </div>
      <p className="mt-4 text-[11px] text-muted-foreground">Pick one, or write your own below</p>
    </div>
  );
}

/** Plain-English question -> answer thread, laid out like a standard chat. */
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
    <section aria-label="AI chat" className="flex h-[72vh] min-h-[480px] flex-col">
      <div
        className="flex-1 overflow-y-auto"
        role="log"
        aria-live="polite"
        aria-label="Conversation"
      >
        {messages.length === 0 ? (
          <EmptyState onPick={setQuestion} />
        ) : (
          <div className="mx-auto w-full max-w-[720px] space-y-8 px-1 py-2">
            {messages.map((message) =>
              message.role === "user" ? (
                <div key={message.id} className="flex justify-end">
                  <div className="max-w-[80%] rounded-3xl rounded-br-lg bg-secondary px-5 py-3 text-sm leading-relaxed text-secondary-foreground">
                    {message.text}
                  </div>
                </div>
              ) : (
                <div key={message.id} className="max-w-[92%] space-y-5">
                  {message.pending ? (
                    <div
                      className="flex items-center gap-2 py-1 text-sm text-muted-foreground"
                      role="status"
                      aria-live="polite"
                    >
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      Thinking…
                    </div>
                  ) : message.error ? (
                    <ErrorState message={message.error} />
                  ) : message.result ? (
                    <AssistantAnswer result={message.result} />
                  ) : null}
                </div>
              ),
            )}
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        className="mx-auto w-full max-w-[720px] pt-3"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div
          className={cn(
            "flex items-end gap-2 rounded-3xl border border-input bg-card px-5 py-3 shadow-[0_2px_16px_-6px_rgba(24,25,27,0.12)] transition-shadow duration-200",
            "focus-within:border-ring/40 focus-within:ring-2 focus-within:ring-ring/20",
          )}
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
              "min-h-8 w-full resize-none bg-transparent text-sm leading-6 outline-none placeholder:text-muted-foreground",
              "disabled:cursor-not-allowed disabled:opacity-50",
            )}
          />
          <button
            type="submit"
            disabled={!canSend}
            aria-label="Send"
            title="Send"
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-full transition-colors duration-200",
              canSend
                ? "bg-primary text-primary-foreground hover:bg-primary/90"
                : "bg-muted text-muted-foreground",
            )}
          >
            <ArrowUp className="size-4" aria-hidden="true" />
          </button>
        </div>
        <p className="mt-2 text-center text-[11px] text-muted-foreground">
          Answers are read-only — nothing can be changed in your data
        </p>
      </form>
    </section>
  );
}
