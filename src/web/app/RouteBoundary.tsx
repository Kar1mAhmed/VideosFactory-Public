// Catches a page that throws while rendering, so the shell stays and the person can try again.
// A chunk that failed to load (often a deploy since the tab was opened) reloads the tab once by
// itself; if that already happened in the last minute, the message and its Reload button show.
import { Component, type ErrorInfo, type ReactNode } from "react";
import { isChunkError, reloadOnceForNewVersion } from "../lib/lazy";
import { Button } from "../ui";

export interface RouteBoundaryProps {
  children: ReactNode;
  /** When this changes (the path), a page that failed is tried again. */
  resetKey: string;
}

interface RouteBoundaryState {
  error: unknown;
  /** The tab is reloading itself to get the new build. */
  reloading: boolean;
}

export class RouteBoundary extends Component<RouteBoundaryProps, RouteBoundaryState> {
  state: RouteBoundaryState = { error: null, reloading: false };

  static getDerivedStateFromError(error: unknown): RouteBoundaryState {
    return { error, reloading: false };
  }

  componentDidUpdate(prev: RouteBoundaryProps) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null, reloading: false });
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error("A page failed to render.", error, info.componentStack);
    if (isChunkError(error) && reloadOnceForNewVersion()) this.setState({ reloading: true });
  }

  retry = () => {
    if (isChunkError(this.state.error)) window.location.reload();
    else this.setState({ error: null, reloading: false });
  };

  render() {
    const { error, reloading } = this.state;
    if (!error) return this.props.children;
    if (reloading)
      return (
        <div className="page">
          <p className="muted" role="status">
            Loading the latest version of the dashboard…
          </p>
        </div>
      );
    const chunk = isChunkError(error);
    return (
      <div className="page">
        <div className="empty route-error" role="alert">
          <p className="h3">{chunk ? "This page could not be loaded." : "This page ran into a problem."}</p>
          <p className="muted">
            {chunk
              ? "The dashboard may have been updated since you opened it, or the connection dropped. Reloading fixes it."
              : error instanceof Error
                ? error.message
                : "Something went wrong."}
          </p>
          <Button variant="ghost" size="sm" onClick={this.retry}>
            {chunk ? "Reload" : "Try again"}
          </Button>
        </div>
      </div>
    );
  }
}
