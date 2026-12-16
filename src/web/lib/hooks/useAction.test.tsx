/// <reference types="@testing-library/jest-dom/vitest" />
// useAction: pending, one run at a time, toasts for success and failure.
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../http";
import { ToastContext, type ToastFn } from "../toast";
import { useAction } from "./useAction";

const withToast = (toast: ToastFn) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <ToastContext.Provider value={toast}>{children}</ToastContext.Provider>;
  };

describe("useAction", () => {
  it("is pending while the work runs, ignores a second run meanwhile, and toasts success", async () => {
    const toast = vi.fn();
    let finish: (v: string) => void = () => {};
    const work = vi.fn(() => new Promise<string>((r) => (finish = r)));
    const { result } = renderHook(() => useAction(work, { success: (v) => `Saved ${v}` }), { wrapper: withToast(toast) });
    let first: Promise<string | undefined> = Promise.resolve(undefined);
    let second: Promise<string | undefined> = Promise.resolve(undefined);
    act(() => {
      first = result.current.run();
      second = result.current.run();
    });
    expect(result.current.pending).toBe(true);
    expect(work).toHaveBeenCalledTimes(1);
    expect(await second).toBeUndefined();
    await act(async () => {
      finish("v3");
      await first;
    });
    expect(await first).toBe("v3");
    expect(result.current.pending).toBe(false);
    expect(toast).toHaveBeenCalledWith("Saved v3");
  });

  it("toasts the server's message on failure and calls onError", async () => {
    const toast = vi.fn();
    const onError = vi.fn();
    const { result } = renderHook(() => useAction(async () => Promise.reject(new ApiError(400, "Give the style a name.")), { onError }), {
      wrapper: withToast(toast),
    });
    await act(async () => {
      expect(await result.current.run()).toBeUndefined();
    });
    expect(toast).toHaveBeenCalledWith("Give the style a name.", { tone: "danger" });
    expect(onError).toHaveBeenCalledOnce();
    expect(result.current.pending).toBe(false);
  });
});
