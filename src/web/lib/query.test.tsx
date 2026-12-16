/// <reference types="@testing-library/jest-dom/vitest" />
// The query cache: one request per key, cached data at once, revalidation, invalidate.
import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearQueryCache, fetchQuery, getQueryData, invalidate, keyMatches, optimisticUpdate, prefetchQuery, setQueryData, useQuery } from "./query";

afterEach(() => clearQueryCache());

function Names({ fetcher, id = "list", staleTime }: { fetcher: () => Promise<string[]>; id?: string; staleTime?: number }) {
  const q = useQuery("/names", fetcher, { staleTime });
  if (q.loading) return <p>Loading {id}</p>;
  if (q.error && !q.data) return <p>Error {q.error}</p>;
  return (
    <p>
      {id}: {q.data?.join(", ")}
      {q.refreshing ? " (refreshing)" : ""}
    </p>
  );
}

const deferred = <T,>() => {
  let resolve: (v: T) => void = () => {};
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
};

describe("useQuery", () => {
  it("shares one request between components asking for the same key", async () => {
    const fetcher = vi.fn(async () => ["Ada", "Bo"]);
    render(
      <>
        <Names fetcher={fetcher} id="a" />
        <Names fetcher={fetcher} id="b" />
      </>,
    );
    expect(await screen.findByText("a: Ada, Bo")).toBeInTheDocument();
    expect(screen.getByText("b: Ada, Bo")).toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("shows cached data at once on the next visit and revalidates behind it", async () => {
    const first = vi.fn(async () => ["Ada"]);
    const { unmount } = render(<Names fetcher={first} />);
    expect(await screen.findByText("list: Ada")).toBeInTheDocument();
    unmount();

    const later = deferred<string[]>();
    const second = vi.fn(() => later.promise);
    render(<Names fetcher={second} staleTime={0} />);
    // No loading state: the last data shows immediately, marked as refreshing.
    expect(screen.getByText("list: Ada (refreshing)")).toBeInTheDocument();
    expect(second).toHaveBeenCalledTimes(1);
    await act(async () => later.resolve(["Ada", "Cy"]));
    expect(screen.getByText("list: Ada, Cy")).toBeInTheDocument();
  });

  it("keeps the data when a background refresh fails", async () => {
    render(<Names fetcher={async () => ["Ada"]} />);
    await screen.findByText("list: Ada");
    clearQueryCache();
    setQueryData("/names", ["Ada"]);
    const { unmount } = render(<Names fetcher={async () => Promise.reject(new Error("Offline"))} id="again" />);
    expect(await screen.findByText("again: Ada")).toBeInTheDocument();
    unmount();
  });

  it("refetches the keys on screen after invalidate, including keys under a prefix", async () => {
    let n = 0;
    const fetcher = vi.fn(async () => [`v${++n}`]);
    render(<Names fetcher={fetcher} />);
    expect(await screen.findByText("list: v1")).toBeInTheDocument();
    await act(() => invalidate("/names"));
    expect(screen.getByText("list: v2")).toBeInTheDocument();
    expect(keyMatches("/names/abc", "/names")).toBe(true);
    expect(keyMatches("/names?x=1", "/names")).toBe(true);
    expect(keyMatches("/namesake", "/names")).toBe(false);
  });

  it("applies an optimistic change at once and rolls it back when the save fails", async () => {
    render(<Names fetcher={async () => ["Ada"]} />);
    await screen.findByText("list: Ada");
    const save = deferred<void>();
    let failed: unknown = null;
    let run: Promise<void> = Promise.resolve();
    act(() => {
      run = optimisticUpdate<string[], void>(
        "/names",
        (old = []) => [...old, "Bo"],
        () => save.promise.then(() => Promise.reject(new Error("No"))),
      ).catch((e: unknown) => {
        failed = e;
      });
    });
    expect(screen.getByText("list: Ada, Bo")).toBeInTheDocument();
    await act(async () => {
      save.resolve();
      await run;
    });
    expect(failed).toBeInstanceOf(Error);
    expect(screen.getByText("list: Ada")).toBeInTheDocument();
  });

  it("does not fetch again on mount what a hover just prefetched", async () => {
    const fetcher = vi.fn(async () => ["Ada"]);
    await act(async () => {
      prefetchQuery("/names", fetcher);
    });
    render(<Names fetcher={fetcher} />);
    expect(screen.getByText("list: Ada")).toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("forgets everything on sign-out", async () => {
    render(<Names fetcher={async () => ["Ada"]} />);
    await screen.findByText("list: Ada");
    act(() => window.dispatchEvent(new Event("vf:signed-out")));
    expect(getQueryData("/names")).toBeUndefined();
  });
});

describe("sign-out", () => {
  it("empties the cache on a 401 even when no query has mounted yet", () => {
    setQueryData("/secret", ["x"]);
    window.dispatchEvent(new Event("vf:signed-out"));
    expect(getQueryData("/secret")).toBeUndefined();
  });
});

describe("query cache races", () => {
  it("never lets an older, slower request overwrite a newer one", async () => {
    const slow = deferred<string[]>();
    const fast = deferred<string[]>();
    const answers = [slow.promise, fast.promise];
    render(<Names fetcher={() => answers.shift() ?? fast.promise} />);
    // The first request is still out when something announces a change: a second one starts.
    await act(async () => {
      void invalidate("/names");
    });
    await act(async () => fast.resolve(["new"]));
    expect(screen.getByText("list: new")).toBeInTheDocument();
    await act(async () => slow.resolve(["old"]));
    expect(screen.getByText("list: new")).toBeInTheDocument();
  });

  it("keeps showing refreshing while the newer request runs", async () => {
    const first = deferred<string[]>();
    const second = deferred<string[]>();
    setQueryData("/names", ["cached"]);
    const answers = [first.promise, second.promise];
    render(<Names fetcher={() => answers.shift() ?? second.promise} staleTime={0} />);
    await act(async () => {
      void invalidate("/names");
    });
    await act(async () => first.resolve(["old"]));
    expect(screen.getByText("list: cached (refreshing)")).toBeInTheDocument();
    await act(async () => second.resolve(["new"]));
    expect(screen.getByText("list: new")).toBeInTheDocument();
  });

  it("drops a GET that started before a save wrote the key", async () => {
    const get = deferred<string[]>();
    const running = fetchQuery("/names", () => get.promise);
    setQueryData("/names", ["saved"]);
    get.resolve(["before the save"]);
    await running;
    expect(getQueryData("/names")).toEqual(["saved"]);
  });

  it("drops a GET that started before an optimistic change", async () => {
    setQueryData("/names", ["Ada"]);
    const get = deferred<string[]>();
    const running = fetchQuery("/names", () => get.promise);
    const save = deferred<void>();
    const done = optimisticUpdate<string[], void>(
      "/names",
      (old = []) => [...old, "Bo"],
      () => save.promise,
    );
    get.resolve(["Ada"]);
    await running;
    expect(getQueryData("/names")).toEqual(["Ada", "Bo"]);
    save.resolve();
    await done;
    expect(getQueryData("/names")).toEqual(["Ada", "Bo"]);
  });

  it("undoes only its own change when two optimistic changes overlap and the first fails", async () => {
    setQueryData("/names", ["Ada"]);
    const a = deferred<void>();
    const b = deferred<void>();
    const add = (name: string, save: () => Promise<void>) =>
      optimisticUpdate<string[], void>(
        "/names",
        (old = []) => [...old, name],
        save,
        (cur = []) => cur.filter((n) => n !== name),
      );
    const first = add("Bo", () => a.promise.then(() => Promise.reject(new Error("No")))).catch(() => "failed");
    const second = add("Cy", () => b.promise);
    b.resolve();
    await second;
    a.resolve();
    expect(await first).toBe("failed");
    expect(getQueryData("/names")).toEqual(["Ada", "Cy"]);
  });

  it("without undo, does not wipe a change written after its own", async () => {
    setQueryData("/names", ["Ada"]);
    const a = deferred<void>();
    const first = optimisticUpdate<string[], void>(
      "/names",
      (old = []) => [...old, "Bo"],
      () => a.promise.then(() => Promise.reject(new Error("No"))),
    ).catch(() => "failed");
    setQueryData<string[]>("/names", (old = []) => [...old, "Cy"]);
    a.resolve();
    expect(await first).toBe("failed");
    expect(getQueryData("/names")).toEqual(["Ada", "Bo", "Cy"]);
  });

  it("evicts the least recently used key, not the first one ever written", () => {
    setQueryData("/keep", 1);
    for (let i = 0; i < 299; i++) setQueryData(`/k${i}`, i);
    setQueryData("/keep", 2);
    setQueryData("/one-more", 0);
    expect(getQueryData("/keep")).toBe(2);
    expect(getQueryData("/k0")).toBeUndefined();
    expect(getQueryData("/k1")).toBe(1);
  });
});
