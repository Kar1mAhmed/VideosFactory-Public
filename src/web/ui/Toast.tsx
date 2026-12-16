// Short messages at the bottom of the screen: "Saved", or a failure in red.
// Use `useToast()` (from lib/toast, re-exported here) inside a ToastProvider.
// Two live regions side by side, never nested: successes in a polite status region, failures in an
// alert region. A failure stays until its × is pressed, or 10 s after the pointer and the focus
// have left it, so it can be read in full.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ToastContext, toastTone, type ToastOptions, type ToastTone } from "../lib/toast";
import { Icon } from "./Icon";

export { useToast, type ToastFn, type ToastOptions, type ToastTone } from "../lib/toast";

interface ToastItem {
  id: number;
  text: string;
  tone: ToastTone;
}

export interface ToastProviderProps {
  children: ReactNode;
}

const OK_MS = 3200;
const DANGER_MS = 10_000;
let nextId = 1;

export function ToastProvider({ children }: ToastProviderProps) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((t) => t.filter((x) => x.id !== id));
  }, []);
  const schedule = useCallback(
    (id: number, ms: number) => {
      clearTimeout(timers.current.get(id));
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), ms),
      );
    },
    [dismiss],
  );
  const pause = (id: number) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
  };

  const push = useCallback(
    (text: string, options?: ToastOptions | boolean) => {
      const id = nextId++;
      const tone = toastTone(options);
      setToasts((t) => [...t, { id, text, tone }]);
      schedule(id, tone === "danger" ? DANGER_MS : OK_MS);
    },
    [schedule],
  );

  useEffect(() => {
    const all = timers.current;
    return () => all.forEach((t) => clearTimeout(t));
  }, []);

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toasts">
        <div role="status" aria-live="polite" className="toast-region">
          {toasts
            .filter((t) => t.tone === "ok")
            .map((t) => (
              <div key={t.id} className="toast">
                {t.text}
              </div>
            ))}
        </div>
        {/* role="alert" is announced when it appears, so this region exists only while a failure shows. */}
        {toasts.some((t) => t.tone === "danger") ? (
          <div role="alert" className="toast-region">
            {toasts
              .filter((t) => t.tone === "danger")
              .map((t) => (
                <div
                  key={t.id}
                  className="toast danger"
                  onMouseEnter={() => pause(t.id)}
                  onMouseLeave={() => schedule(t.id, DANGER_MS)}
                  onFocus={() => pause(t.id)}
                  onBlur={() => schedule(t.id, DANGER_MS)}
                >
                  <span>{t.text}</span>
                  <button type="button" className="toast-close" aria-label="Dismiss" onClick={() => dismiss(t.id)}>
                    <Icon name="close" size={14} />
                  </button>
                </div>
              ))}
          </div>
        ) : null}
      </div>
    </ToastContext.Provider>
  );
}
