/// <reference types="@testing-library/jest-dom/vitest" />
// Page code ahead of the click: any in-app link preloads its page on hover, focus or touch; the
// rest loads one module per idle period, and not at all on a metered or 2G connection.
import { afterEach, describe, expect, it, vi } from "vitest";
import { installLinkPreload, preloadPagesWhenIdle } from "./preload";

const preloadPath = vi.hoisted(() => vi.fn());
vi.mock("./pages", () => ({ preloadPath }));

afterEach(() => {
  preloadPath.mockReset();
  document.body.innerHTML = "";
  Object.defineProperty(navigator, "connection", { value: undefined, configurable: true });
});

describe("installLinkPreload", () => {
  it("preloads the page of any in-app link that is pointed at, focused or touched", () => {
    document.body.innerHTML = `
      <a href="/styles/abc"><span id="inner">A style</span></a>
      <a href="/ideas" id="ideas">Ideas</a>
      <a href="https://example.com/x" id="out">Out</a>
      <a href="/api/assets/x.png" id="file">File</a>`;
    const remove = installLinkPreload();
    document.getElementById("inner")?.dispatchEvent(new Event("pointerover", { bubbles: true }));
    document.getElementById("ideas")?.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    document.getElementById("out")?.dispatchEvent(new Event("touchstart", { bubbles: true }));
    document.getElementById("file")?.dispatchEvent(new Event("pointerover", { bubbles: true }));
    expect(preloadPath.mock.calls).toEqual([["/styles/abc"], ["/ideas"]]);
    remove();
    document.getElementById("ideas")?.dispatchEvent(new Event("pointerover", { bubbles: true }));
    expect(preloadPath).toHaveBeenCalledTimes(2);
  });
});

describe("preloadPagesWhenIdle", () => {
  const modules = () => [0, 1, 2].map(() => ({ preload: vi.fn(async () => undefined) }));

  it("loads one module per idle period, in order", async () => {
    const waiting: (() => void)[] = [];
    const idle = (run: () => void) => {
      waiting.push(run);
      return () => {};
    };
    const list = modules();
    preloadPagesWhenIdle(list, idle);
    expect(list.map((m) => m.preload.mock.calls.length)).toEqual([0, 0, 0]);
    waiting.shift()?.();
    await Promise.resolve();
    await Promise.resolve();
    expect(list.map((m) => m.preload.mock.calls.length)).toEqual([1, 0, 0]);
    waiting.shift()?.();
    await Promise.resolve();
    await Promise.resolve();
    waiting.shift()?.();
    expect(list.map((m) => m.preload.mock.calls.length)).toEqual([1, 1, 1]);
  });

  it("loads nothing when the person saves data", () => {
    Object.defineProperty(navigator, "connection", { value: { saveData: true }, configurable: true });
    const idle = vi.fn(() => () => {});
    preloadPagesWhenIdle(modules(), idle);
    expect(idle).not.toHaveBeenCalled();
  });

  it("loads nothing on a 2G connection", () => {
    Object.defineProperty(navigator, "connection", { value: { effectiveType: "slow-2g" }, configurable: true });
    const idle = vi.fn(() => () => {});
    preloadPagesWhenIdle(modules(), idle);
    expect(idle).not.toHaveBeenCalled();
  });
});
