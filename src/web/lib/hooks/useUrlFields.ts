// Values kept in the URL's search params, so a list's search, filters, sort, page and open record
// survive a reload and can be shared. The one way the dashboard writes the URL's search params
// (useUrlState is the same for a single value).
// - One call can change several keys together, and calls in a row build on each other: react-router's
//   setter only sees the params of the last render, so this keeps the latest params itself.
// - A value equal to its default, or empty, is left out of the URL.
// - Changes replace the history entry unless `push` is asked for (opening a record, so Back closes it).
// - Keys not in `defaults` are kept as they are.
import { useCallback, useMemo, useRef } from "react";
import { useSearchParams } from "react-router-dom";

export type UrlFields<K extends string> = Record<K, string>;
export type SetUrlFields<K extends string> = (patch: Partial<UrlFields<K>>, options?: { push?: boolean }) => void;

export function useUrlFields<K extends string>(defaults: UrlFields<K>): [UrlFields<K>, SetUrlFields<K>] {
  const [params, setParams] = useSearchParams();
  const latest = useRef(params);
  latest.current = params;
  const key = JSON.stringify(defaults);
  const stable = useMemo(() => JSON.parse(key) as UrlFields<K>, [key]);
  const values = useMemo(() => {
    const out = { ...stable };
    for (const k of Object.keys(stable) as K[]) out[k] = params.get(k) ?? stable[k];
    return out;
  }, [params, stable]);
  const set = useCallback<SetUrlFields<K>>(
    (patch, options) => {
      const next = new URLSearchParams(latest.current);
      for (const [k, v] of Object.entries(patch) as [K, string | undefined][]) {
        if (v === undefined) continue;
        if (v === "" || v === stable[k]) next.delete(k);
        else next.set(k, v);
      }
      latest.current = next;
      setParams(next, { replace: !options?.push });
    },
    [setParams, stable],
  );
  return [values, set];
}
