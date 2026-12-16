// An on/off URL value (a "Mine only" switch) that the tab remembers until it is closed: turned on,
// it stays on every time the page opens again, even from a link without it. The choice is kept in
// sessionStorage under `vf:<key>`, so a new tab or a reopened browser starts with it off.
import { useEffect, useRef } from "react";

const storageKey = (key: string) => `vf:${key}`;

function readSession(key: string): boolean {
  try {
    return sessionStorage.getItem(storageKey(key)) === "1";
  } catch {
    return false;
  }
}

function writeSession(key: string, on: boolean) {
  try {
    if (on) sessionStorage.setItem(storageKey(key), "1");
    else sessionStorage.removeItem(storageKey(key));
  } catch {
    // Storage blocked: the switch works for this page only.
  }
}

/**
 * Keeps `on` (read from the URL) in the tab's memory. When the page opens with it off but the tab
 * remembers it on, `setOn(true)` puts it back in the URL; after that every change is remembered.
 * A null key does nothing (a shared list that only remembers the switch on one page).
 */
export function useSessionUrlFlag(key: string | null, on: boolean, setOn: (on: boolean) => void) {
  const restored = useRef(false);
  useEffect(() => {
    if (key === null) return;
    if (!restored.current) {
      restored.current = true;
      if (!on && readSession(key)) {
        setOn(true);
        return;
      }
    }
    writeSession(key, on);
  }, [key, on, setOn]);
}
