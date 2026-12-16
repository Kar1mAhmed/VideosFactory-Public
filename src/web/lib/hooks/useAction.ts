// Runs a click's work with feedback: `pending` while it runs (give it to <Button pending>), a second
// click while pending is ignored, a failure is toasted with the server's message (or, for a form
// that shows its error next to its fields, handed to onError only).
import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "../http";
import { useToast } from "../toast";

export interface ActionOptions<R> {
  /** Toasted when the work succeeds. A function gets the result. */
  success?: string | ((result: R) => string);
  /** Toasted when it fails, instead of the error's own message. Default: the error's message. */
  error?: string;
  /** Called after success (refresh, close a dialog, navigate). */
  onSuccess?: (result: R) => void;
  /** Called after failure, after the toast (roll back local state, or show the error in place). */
  onError?: (error: unknown) => void;
  /** False: a failure is not toasted; onError shows it next to the form. Default true. */
  toastError?: boolean;
}

export interface Action<A extends unknown[], R> {
  /** Starts the work. Resolves to the result, or undefined if it failed or was already running. */
  run: (...args: A) => Promise<R | undefined>;
  pending: boolean;
}

export function useAction<A extends unknown[], R>(fn: (...args: A) => Promise<R>, options: ActionOptions<R> = {}): Action<A, R> {
  const toast = useToast();
  const [pending, setPending] = useState(false);
  const running = useRef(false);
  const latest = useRef({ fn, options });
  latest.current = { fn, options };
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(
    async (...args: A) => {
      if (running.current) return undefined;
      running.current = true;
      setPending(true);
      const { fn: work, options: o } = latest.current;
      try {
        const result = await work(...args);
        if (o.success) toast(typeof o.success === "function" ? o.success(result) : o.success);
        o.onSuccess?.(result);
        return result;
      } catch (error) {
        if (o.toastError !== false) toast(o.error ?? errorMessage(error), { tone: "danger" });
        o.onError?.(error);
        return undefined;
      } finally {
        running.current = false;
        if (mounted.current) setPending(false);
      }
    },
    [toast],
  );
  return { run, pending };
}
