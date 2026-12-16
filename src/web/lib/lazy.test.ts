import { describe, expect, it, vi } from "vitest";
import { AUTO_RELOAD_WINDOW_MS, isChunkError, reloadOnceForNewVersion } from "./lazy";

const memory = () => {
  const items = new Map<string, string>();
  return { getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, v) };
};

describe("isChunkError", () => {
  it("knows the errors browsers throw for a missing chunk", () => {
    expect(isChunkError(new TypeError("Failed to fetch dynamically imported module: https://x/assets/A.js"))).toBe(true);
    expect(isChunkError(new TypeError("Importing a module script failed."))).toBe(true);
    expect(isChunkError(new Error("Cannot read properties of undefined"))).toBe(false);
  });
});

describe("reloadOnceForNewVersion", () => {
  it("reloads the first time", () => {
    const reload = vi.fn();
    expect(reloadOnceForNewVersion(memory(), reload, 1_000_000)).toBe(true);
    expect(reload).toHaveBeenCalledOnce();
  });

  it("does not reload again within the window, so a chunk that stays missing cannot loop", () => {
    const storage = memory();
    const reload = vi.fn();
    reloadOnceForNewVersion(storage, reload, 1_000_000);
    expect(reloadOnceForNewVersion(storage, reload, 1_000_000 + AUTO_RELOAD_WINDOW_MS - 1)).toBe(false);
    expect(reload).toHaveBeenCalledOnce();
  });

  it("reloads again for a later deploy, once the window has passed", () => {
    const storage = memory();
    const reload = vi.fn();
    reloadOnceForNewVersion(storage, reload, 1_000_000);
    expect(reloadOnceForNewVersion(storage, reload, 1_000_000 + AUTO_RELOAD_WINDOW_MS)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("does nothing when the tab cannot remember the reload (storage blocked)", () => {
    const reload = vi.fn();
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {},
    };
    expect(reloadOnceForNewVersion(blocked, reload, 1_000_000)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});
