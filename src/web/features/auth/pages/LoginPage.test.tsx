/// <reference types="@testing-library/jest-dom/vitest" />
// Signing in: a refusal stays next to the form, with the fields marked, while the person retypes;
// it is not a toast. The next try clears it.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../../lib/http";
import { getQueryData, setQueryData } from "../../../lib/query";
import { ToastProvider } from "../../../ui";
import { signIn } from "../api";
import { LoginPage } from "./LoginPage";

vi.mock("../api", () => ({ signIn: vi.fn() }));

afterEach(() => vi.mocked(signIn).mockReset());

describe("LoginPage", () => {
  it("keeps a wrong password in view while the person types it again", async () => {
    const user = userEvent.setup();
    const onDone = vi.fn(async () => {});
    vi.mocked(signIn).mockRejectedValueOnce(new ApiError(401, "Wrong email or password."));
    render(
      <ToastProvider>
        <LoginPage onDone={onDone} />
      </ToastProvider>,
    );
    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    await user.type(screen.getByLabelText("Password"), "wrong-one");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Wrong email or password.");
    expect(alert).toHaveClass("form-error");
    expect(screen.getByLabelText("Password")).toHaveAttribute("aria-invalid", "true");

    await user.clear(screen.getByLabelText("Password"));
    await user.type(screen.getByLabelText("Password"), "right-one");
    expect(screen.getByRole("alert")).toHaveTextContent("Wrong email or password.");
    expect(screen.getAllByText("Wrong email or password.")).toHaveLength(1);

    vi.mocked(signIn).mockResolvedValueOnce({ ok: true });
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(onDone).toHaveBeenCalledOnce();
    expect(signIn).toHaveBeenLastCalledWith({ email: "ada@example.com", password: "right-one" });
  });

  it("drops whatever the tab cached before, so the next account sees none of it", async () => {
    const user = userEvent.setup();
    setQueryData("/projects", [{ id: "p-of-the-last-person" }]);
    let seen: unknown = "not called";
    const onDone = vi.fn(async () => {
      seen = getQueryData("/projects");
    });
    vi.mocked(signIn).mockResolvedValueOnce({ ok: true });
    render(
      <ToastProvider>
        <LoginPage onDone={onDone} />
      </ToastProvider>,
    );
    await user.type(screen.getByLabelText("Email"), "bo@example.com");
    await user.type(screen.getByLabelText("Password"), "right-one");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(onDone).toHaveBeenCalledOnce();
    expect(seen).toBeUndefined();
  });

  it("sets the tab title to Sign in", () => {
    render(
      <ToastProvider>
        <LoginPage onDone={async () => {}} />
      </ToastProvider>,
    );
    expect(document.title).toBe("Sign in | VideosFactory");
  });
});
