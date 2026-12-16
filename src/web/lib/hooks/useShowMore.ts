// How many rows of a long list are shown with ShowMore: `step` at first, `step` more per click, and
// back to `step` when `resetKey` (the filters) changes, so a new search starts at the top.
import { useCallback, useState } from "react";

export function useShowMore(step: number, resetKey: string) {
  const [state, setState] = useState({ key: resetKey, count: step });
  const count = state.key === resetKey ? state.count : step;
  const more = useCallback(() => setState({ key: resetKey, count: count + step }), [resetKey, count, step]);
  return { count, more };
}
