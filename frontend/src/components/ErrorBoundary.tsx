import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/** Catches render errors so one broken panel cannot blank the whole app. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Unhandled render error", error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div
          role="alert"
          className="surface-raised m-4 rounded-2xl border border-destructive/30 p-6 text-sm"
        >
          <p className="font-semibold">Something went wrong while drawing this page.</p>
          <p className="mt-1 text-muted-foreground">{this.state.error.message}</p>
          <button
            type="button"
            className="mt-3 rounded-md border px-3 py-1.5 text-xs font-medium"
            onClick={() => this.setState({ error: null })}
          >
            Try again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
