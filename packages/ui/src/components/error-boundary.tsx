'use client';

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';
import { Button } from './button';

interface Props {
  children: ReactNode;
  /** Rendered instead of the default panel. Receives a reset callback. */
  fallback?: (error: Error, reset: () => void) => ReactNode;
  onError?: (error: Error, info: ErrorInfo) => void;
}

interface State {
  error: Error | null;
}

/**
 * Catches render-time exceptions in a subtree.
 *
 * Scoped deliberately: one of these wraps each artifact preview, so a single
 * model's broken output degrades that one card rather than blanking the whole
 * comparison page. Note that this cannot catch errors *inside* the sandboxed
 * iframe — those are contained by the sandbox itself.
 */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    this.props.onError?.(error, info);
  }

  private readonly reset = () => this.setState({ error: null });

  override render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    if (this.props.fallback) return this.props.fallback(error, this.reset);

    return (
      <div
        role="alert"
        className="flex flex-col items-center justify-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-8 text-center"
      >
        <AlertTriangle className="h-5 w-5 text-destructive" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold text-foreground">Something broke while rendering this.</p>
          <p className="mt-1 text-xs text-muted-foreground">{error.message}</p>
        </div>
        <Button variant="outline" size="sm" onClick={this.reset}>
          <RotateCw aria-hidden="true" />
          Try again
        </Button>
      </div>
    );
  }
}
