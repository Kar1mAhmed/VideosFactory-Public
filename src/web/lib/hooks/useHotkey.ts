// A keyboard shortcut for the whole page. `combo` is a key with optional modifiers: "j", "Escape",
// "mod+s" (Ctrl on Windows and Linux, Cmd on Mac), "shift+?". Keys typed into a field are ignored
// unless `inFields` is set (for Ctrl+S in an editor).
import { useEffect, useRef } from "react";

export interface HotkeyOptions {
  enabled?: boolean;
  inFields?: boolean;
}

const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

function matchesHotkey(e: KeyboardEvent, combo: string): boolean {
  const parts = combo.toLowerCase().split("+");
  const key = parts.pop() ?? "";
  const want = new Set(parts);
  const mod = isMac() ? e.metaKey : e.ctrlKey;
  if (want.has("mod") !== mod) return false;
  if (!want.has("mod") && (e.ctrlKey || e.metaKey)) return false;
  if (want.has("alt") !== e.altKey) return false;
  if (want.has("shift") && !e.shiftKey) return false;
  return e.key.toLowerCase() === key;
}

const inField = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

export function useHotkey(combo: string, handler: (e: KeyboardEvent) => void, options: HotkeyOptions = {}) {
  const { enabled = true, inFields = false } = options;
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || (!inFields && inField(e.target))) return;
      if (!matchesHotkey(e, combo)) return;
      e.preventDefault();
      latest.current(e);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [combo, enabled, inFields]);
}
