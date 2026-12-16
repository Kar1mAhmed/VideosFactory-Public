/// <reference types="@testing-library/jest-dom/vitest" />
// Back returns to where the person was, but the moment they scroll themselves (a key, the
// scrollbar, the wheel, a touch) the restore stops pulling the page.
import { act, render } from "@testing-library/react";
import { useEffect } from "react";
import { MemoryRouter, useNavigate, type NavigateFunction } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ScrollRestoration } from "./ScrollRestoration";

let navigate: NavigateFunction = () => {};
function Grab() {
  const nav = useNavigate();
  useEffect(() => {
    navigate = nav;
  }, [nav]);
  return null;
}

afterEach(() => vi.restoreAllMocks());

describe("ScrollRestoration", () => {
  for (const [name, event] of [
    ["a key such as PageDown", () => new KeyboardEvent("keydown", { key: "PageDown" })],
    ["the scrollbar or a click", () => new Event("pointerdown")],
  ] as const) {
    it(`stops restoring on Back as soon as the person scrolls with ${name}`, () => {
      const frames: FrameRequestCallback[] = [];
      vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
        frames.push(cb);
        return frames.length;
      });
      vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
        frames[id - 1] = () => {};
      });
      // The page is still short: scrolling to the old place does not get there yet.
      const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
      render(
        <MemoryRouter initialEntries={["/a"]}>
          <ScrollRestoration />
          <Grab />
        </MemoryRouter>,
      );
      Object.defineProperty(window, "scrollY", { value: 800, configurable: true });
      window.dispatchEvent(new Event("scroll"));
      Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
      act(() => navigate("/b"));
      act(() => navigate(-1));
      expect(scrollTo).toHaveBeenLastCalledWith(0, 800);
      const before = scrollTo.mock.calls.length;
      frames.splice(0).forEach((f) => f(0));
      expect(scrollTo.mock.calls.length).toBe(before + 1);

      window.dispatchEvent(event());
      frames.splice(0).forEach((f) => f(0));
      expect(scrollTo.mock.calls.length).toBe(before + 1);
    });
  }
});
