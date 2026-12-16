/// <reference types="@testing-library/jest-dom/vitest" />
// The theme provider: Match system, the stored choice and data-theme on <html>.
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppearanceSection } from "../features/account";
import { THEME_STORAGE_KEY, useTheme } from "../lib/theme";
import { ThemeProvider, resolveTheme } from "./ThemeProvider";

let dark = false;
const listeners = new Set<() => void>();
beforeEach(() => {
  localStorage.clear();
  dark = false;
  listeners.clear();
  window.matchMedia = vi.fn().mockImplementation(() => ({
    get matches() {
      return dark;
    },
    addEventListener: (_: string, l: () => void) => listeners.add(l),
    removeEventListener: (_: string, l: () => void) => listeners.delete(l),
  }));
});
afterEach(() => {
  delete document.documentElement.dataset.theme;
});

function Resolved() {
  return <p>Resolved: {useTheme().resolved}</p>;
}

describe("ThemeProvider", () => {
  it("resolves Match system from the device", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
  });

  it("starts from the stored choice and sets data-theme on <html>", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "dark");
    render(
      <ThemeProvider>
        <Resolved />
      </ThemeProvider>,
    );
    expect(screen.getByText("Resolved: dark")).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
  });

  it("follows the device live on Match system", () => {
    render(
      <ThemeProvider>
        <Resolved />
      </ThemeProvider>,
    );
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement.style.colorScheme).toBe("light");
    act(() => {
      dark = true;
      listeners.forEach((l) => l());
    });
    expect(screen.getByText("Resolved: dark")).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe("dark");
  });
});

describe("Account → Appearance", () => {
  it("switches theme from the three choices, by click and by arrow keys, and saves the choice", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ThemeProvider onChange={onChange}>
        <AppearanceSection />
      </ThemeProvider>,
    );
    const group = screen.getByRole("radiogroup", { name: "Appearance" });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Match system/ })).toHaveAttribute("aria-checked", "true");
    await user.click(screen.getByRole("radio", { name: /Dark/ }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(onChange).toHaveBeenLastCalledWith("dark");
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("radio", { name: /Light/ })).toHaveFocus();
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
  });
});
