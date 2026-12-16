// The toast channel. lib/ owns the context so hooks (useAction) can report without importing ui/;
// ui/Toast.tsx renders the messages.
import { createContext, useContext } from "react";

export type ToastTone = "ok" | "danger";

export interface ToastOptions {
  /** danger: a failure, in red, announced as an alert; it stays until closed (or 10 s unattended). */
  tone?: ToastTone;
}

/**
 * Shows a short message: `toast("Saved")`, `toast("Could not save.", { tone: "danger" })`.
 * A boolean second argument (true = danger) is the old form, kept so older callers still work.
 */
export type ToastFn = (text: string, options?: ToastOptions | boolean) => void;

export const ToastContext = createContext<ToastFn>(() => {});

/** The toast function of the nearest ToastProvider. */
export const useToast = () => useContext(ToastContext);

/** The tone a toast call asked for, from either form. */
export const toastTone = (options?: ToastOptions | boolean): ToastTone =>
  options === true || (typeof options === "object" && options.tone === "danger") ? "danger" : "ok";
