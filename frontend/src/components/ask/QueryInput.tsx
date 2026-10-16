import type { ReactNode } from "react";

interface QueryInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  isPending: boolean;
}

const MIN_LENGTH = 3;
export const MAX_QUESTION_LENGTH = 500;

/** Controlled question input; submits on the button or Enter (Shift+Enter = newline). */
export function QueryInput({ value, onChange, onSubmit, isPending }: QueryInputProps): ReactNode {
  const canSubmit = value.trim().length >= MIN_LENGTH && !isPending;

  return (
    <form
      className="query"
      onSubmit={(event) => {
        event.preventDefault();
        if (canSubmit) onSubmit();
      }}
    >
      <label className="query__label" htmlFor="ask-question">
        Ask a question about the data
      </label>
      <textarea
        id="ask-question"
        className="query__input"
        placeholder="e.g. Which genres have the highest ROI?"
        value={value}
        maxLength={MAX_QUESTION_LENGTH}
        rows={2}
        disabled={isPending}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            if (canSubmit) onSubmit();
          }
        }}
      />
      <div className="query__actions">
        <span className="query__count">
          {value.length}/{MAX_QUESTION_LENGTH}
        </span>
        <button type="submit" className="query__submit" disabled={!canSubmit}>
          {isPending ? "Asking…" : "Ask"}
        </button>
      </div>
    </form>
  );
}
