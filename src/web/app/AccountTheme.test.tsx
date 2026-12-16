/// <reference types="@testing-library/jest-dom/vitest" />
// The theme saved on the account: applied on sign-in, changed at once and saved.
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Theme } from "../../../shared/contracts/auth";
import { AppearanceSection } from "../features/account";
import { ToastProvider } from "../ui";
import { THEME_STORAGE_KEY } from "../lib/theme";
import { AccountTheme } from "./AccountTheme";
import { ThemeProvider } from "./ThemeProvider";

const deferred = <T,>() => {
  let resolve: (v: T) => void = () => {};
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeEach(() => {
  localStorage.clear();
  window.matchMedia = vi.fn().mockImplementation(() => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.theme;
});

function setup(theme: Theme, onSaved = vi.fn()) {
  render(
    <ThemeProvider>
      <ToastProvider>
        <AccountTheme theme={theme} onSaved={onSaved}>
          <AppearanceSection />
        </AccountTheme>
      </ToastProvider>
    </ThemeProvider>,
  );
  return { onSaved, user: userEvent.setup() };
}

describe("The theme saved on the account", () => {
  it("is applied on sign-in over the browser's own value, and mirrored to localStorage", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "light");
    setup("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(screen.getByRole("radio", { name: /Dark/ })).toHaveAttribute("aria-checked", "true");
  });

  it("changes at once when picked and is saved on the account", async () => {
    const reply = deferred<Response>();
    const fetch = vi.fn(() => reply.promise);
    vi.stubGlobal("fetch", fetch);
    const { user, onSaved } = setup("light");
    await user.click(screen.getByRole("radio", { name: /Dark/ }));
    // Before the server answers, the page is already dark.
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(fetch).toHaveBeenCalledWith("/api/auth/theme", expect.objectContaining({ method: "PUT", body: JSON.stringify({ theme: "dark" }) }));
    await act(async () => reply.resolve(json(200, { ok: true, theme: "dark" })));
    expect(onSaved).toHaveBeenCalledWith("dark");
  });

  it("goes back to the saved theme with a message when the save fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(500, { error: "The database is busy." })),
    );
    const { user, onSaved } = setup("light");
    await user.click(screen.getByRole("radio", { name: /Dark/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The theme was not saved. The database is busy.");
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
    expect(screen.getByRole("radio", { name: /Light/ })).toHaveAttribute("aria-checked", "true");
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("keeps only the newest of quick changes: an older failure does not undo a newer choice", async () => {
    const first = deferred<Response>();
    const second = deferred<Response>();
    vi.stubGlobal("fetch", vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise));
    const { user } = setup("light");
    await user.click(screen.getByRole("radio", { name: /Dark/ }));
    await user.click(screen.getByRole("radio", { name: /Match system/ }));
    await act(async () => first.resolve(json(500, { error: "Busy." })));
    expect(screen.getByRole("radio", { name: /Match system/ })).toHaveAttribute("aria-checked", "true");
    await act(async () => second.resolve(json(200, { ok: true, theme: "system" })));
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("system");
  });
});
