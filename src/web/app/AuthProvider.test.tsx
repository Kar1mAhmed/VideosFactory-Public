/// <reference types="@testing-library/jest-dom/vitest" />
// "/" is always the public home page (what the product is, how to get access, the policies), which
// platform reviews need; signed in, it offers the dashboard, which starts at /projects. Signed out,
// any other address asks the person to sign in.
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { stubApi } from "../../../tests/ui/fetch-stub";
import { ToastProvider } from "../ui";
import { AuthProvider } from "./AuthProvider";

afterEach(() => vi.restoreAllMocks());

const ADA = {
  id: "usr_ada",
  email: "ada@example.test",
  name: "Ada",
  role: "admin",
  is_active: 1,
  has_password: 1,
  created_at: "2026-12-01T00:00:00Z",
  theme: "light",
  avatarUrl: null,
};

const at = (path: string, user: typeof ADA | null) => {
  stubApi({ "GET /auth/state": { user, needsSetup: false } });
  render(
    <MemoryRouter initialEntries={[path]}>
      <ToastProvider>
        <AuthProvider>
          <p>the dashboard</p>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
};
const signedOutAt = (path: string) => at(path, null);

describe("AuthProvider, signed out", () => {
  it("shows the home page at /, with the way to sign in, request access and read the policies", async () => {
    signedOutAt("/");
    expect(await screen.findByRole("heading", { level: 1, name: /Short videos made with AI/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Posting to TikTok" })).toBeInTheDocument();
    for (const name of ["Ideas", "Scripts", "Styles", "Libraries", "Claude, through MCP", "Scheduling"])
      expect(screen.getByRole("heading", { name })).toBeInTheDocument();
    for (const [name, href] of [
      ["Styles", "#styles"],
      ["Features", "#features"],
      ["How it works", "#how"],
      ["Publishing", "#publishing"],
      ["Access", "#access"],
    ])
      expect(screen.getByRole("link", { name })).toHaveAttribute("href", href);
    // Real frames of the starter styles, each described once (the strip's loop copy is hidden).
    expect(screen.getByRole("img", { name: /Paper Cutout style: A paper cat/ })).toHaveAttribute("src", "/home/paper-cutout-03.jpg");
    expect(screen.getAllByRole("img", { name: /Dark Dream style: A knight/ })).toHaveLength(1);
    expect(screen.getAllByRole("link", { name: "Sign in" })[0]).toHaveAttribute("href", "/login");
    for (const link of screen.getAllByRole("link", { name: /Request access/ })) expect(link).toHaveAttribute("href", expect.stringMatching(/^mailto:/));
    expect(screen.getByRole("link", { name: "Privacy policy" })).toHaveAttribute("href", "/privacy.html");
    expect(screen.getByRole("link", { name: "Terms of service" })).toHaveAttribute("href", "/terms.html");
    expect(screen.queryByText("the dashboard")).toBeNull();
  });

  it("asks to sign in anywhere else", async () => {
    signedOutAt("/login");
    expect(await screen.findByLabelText("Password")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Posting to TikTok" })).toBeNull();
  });
});

describe("AuthProvider, signed in", () => {
  it("still shows the home page at /, with the way into the dashboard", async () => {
    at("/", ADA);
    expect(await screen.findByRole("heading", { level: 1, name: /Short videos made with AI/ })).toBeInTheDocument();
    for (const link of screen.getAllByRole("link", { name: "Open dashboard" })) expect(link).toHaveAttribute("href", "/projects");
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
    expect(screen.queryByText("the dashboard")).toBeNull();
  });

  it("shows the dashboard everywhere else", async () => {
    at("/projects", ADA);
    expect(await screen.findByText("the dashboard")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Posting to TikTok" })).toBeNull();
  });
});
