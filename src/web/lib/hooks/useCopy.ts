// Copies text to the clipboard and remembers for a moment that it did, so the control can say
// "Copied". A refused clipboard just leaves it unsaid.
import { useCallback, useEffect, useRef, useState } from "react";

export function useCopy(): [boolean, (text: string) => Promise<void>] {
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setDone(false), 1600);
    } catch {
      setDone(false);
    }
  }, []);
  return [done, copy];
}
