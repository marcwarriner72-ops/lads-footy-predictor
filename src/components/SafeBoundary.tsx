import { Component, type ReactNode } from "react";

import { reportLovableError } from "@/lib/lovable-error-reporting";

type Props = { children: ReactNode; fallback?: ReactNode; label?: string };
type State = { hasError: boolean };

/**
 * Keeps a non-critical strip of UI (ticker, banners, reminders) from taking the
 * whole page down with it if one of its queries or renders throws.
 */
export class SafeBoundary extends Component<Props, State> {
  override state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  override componentDidCatch(error: Error) {
    console.error(error);
    reportLovableError(error, { boundary: this.props.label ?? "safe_boundary" });
  }

  override render() {
    if (this.state.hasError) return this.props.fallback ?? null;
    return this.props.children;
  }
}
