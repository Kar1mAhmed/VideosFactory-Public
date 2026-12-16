// The draft of a form editing server data: newer data is taken while clean, kept out while dirty,
// and a save becomes the new base.
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { changedFields, useServerDraft } from "./useServerDraft";

interface Props {
  server: { a: string; b: string };
  version: number;
}

const setup = (initial: Props) => renderHook((p: Props) => useServerDraft(p.server, p.version), { initialProps: initial });

describe("useServerDraft", () => {
  it("starts from the server data, clean", () => {
    const { result } = setup({ server: { a: "1", b: "1" }, version: 1 });
    expect(result.current.draft).toEqual({ a: "1", b: "1" });
    expect(result.current.dirty).toBe(false);
    expect(result.current.newer).toBe(false);
    expect(result.current.baseVersion).toBe(1);
  });

  it("takes newer server data while clean", () => {
    const { result, rerender } = setup({ server: { a: "1", b: "1" }, version: 1 });
    rerender({ server: { a: "2", b: "1" }, version: 2 });
    expect(result.current.draft).toEqual({ a: "2", b: "1" });
    expect(result.current.baseVersion).toBe(2);
    expect(result.current.newer).toBe(false);
  });

  it("keeps the edits while dirty and says a newer version exists", () => {
    const { result, rerender } = setup({ server: { a: "1", b: "1" }, version: 1 });
    act(() => result.current.setDraft((d) => ({ ...d, b: "mine" })));
    rerender({ server: { a: "2", b: "1" }, version: 2 });
    expect(result.current.draft).toEqual({ a: "1", b: "mine" });
    expect(result.current.dirty).toBe(true);
    expect(result.current.newer).toBe(true);
    expect(result.current.baseVersion).toBe(1);
    expect(result.current.latestVersion).toBe(2);
    expect(changedFields(result.current.base, result.current.draft)).toEqual({ b: "mine" });
  });

  it("discard drops the edits and loads the newer data", () => {
    const { result, rerender } = setup({ server: { a: "1", b: "1" }, version: 1 });
    act(() => result.current.setDraft({ a: "1", b: "mine" }));
    rerender({ server: { a: "2", b: "1" }, version: 2 });
    act(() => result.current.discard());
    expect(result.current.draft).toEqual({ a: "2", b: "1" });
    expect(result.current.dirty).toBe(false);
    expect(result.current.newer).toBe(false);
  });

  it("takes the newer data once the edits are undone by hand", () => {
    const { result, rerender } = setup({ server: { a: "1", b: "1" }, version: 1 });
    act(() => result.current.setDraft({ a: "1", b: "mine" }));
    rerender({ server: { a: "2", b: "1" }, version: 2 });
    act(() => result.current.setDraft({ a: "1", b: "1" }));
    expect(result.current.draft).toEqual({ a: "2", b: "1" });
    expect(result.current.newer).toBe(false);
  });

  it("a new version with the same data only moves the base version, even while dirty", () => {
    const { result, rerender } = setup({ server: { a: "1", b: "1" }, version: 1 });
    act(() => result.current.setDraft({ a: "1", b: "mine" }));
    rerender({ server: { a: "1", b: "1" }, version: 2 });
    expect(result.current.draft).toEqual({ a: "1", b: "mine" });
    expect(result.current.newer).toBe(false);
    expect(result.current.baseVersion).toBe(2);
  });

  it("a save becomes the base and the draft; a render with the old data does not undo it", () => {
    const { result, rerender } = setup({ server: { a: "1", b: "1" }, version: 1 });
    act(() => result.current.setDraft({ a: "1", b: "mine" }));
    act(() => result.current.saved({ a: "1", b: "mine" }, 2));
    expect(result.current.dirty).toBe(false);
    expect(result.current.baseVersion).toBe(2);
    rerender({ server: { a: "1", b: "1" }, version: 1 });
    expect(result.current.draft).toEqual({ a: "1", b: "mine" });
    rerender({ server: { a: "1", b: "mine" }, version: 2 });
    expect(result.current.draft).toEqual({ a: "1", b: "mine" });
    expect(result.current.newer).toBe(false);
  });
});
