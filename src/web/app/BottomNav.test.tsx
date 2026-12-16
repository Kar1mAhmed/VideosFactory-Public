/// <reference types="@testing-library/jest-dom/vitest" />
// The phone bar and its menu: every sidebar page is reachable on a phone, the current page is marked,
// and picking a page in the menu closes it.
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { BottomNav } from "./BottomNav";
import { NAV } from "./nav";

vi.mock("../features/tasks", () => ({ useMyOpenTasks: () => 2 }));
vi.mock("../features/auth", () => ({ useAuth: () => ({ user: { id: "u1", name: "Ada Lovelace", email: "a@x", role: "admin" } }) }));

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

function setup(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="*"
          element={
            <>
              <Where />
              <BottomNav />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
  return userEvent.setup();
}

describe("BottomNav", () => {
  it("shows the everyday pages and Menu, marking the current page", () => {
    setup("/projects/p1");
    const bar = screen.getByRole("navigation", { name: "Main" });
    expect(
      within(bar)
        .getAllByRole("link")
        .map((l) => l.textContent),
    ).toEqual(["Projects", "Ideas", "2Tasks", "Videos"]);
    expect(within(bar).getByLabelText("2 open")).toBeInTheDocument();
    expect(within(bar).getByRole("link", { name: "Projects" })).toHaveClass("active");
    expect(within(bar).getByRole("button", { name: "Menu" })).not.toHaveClass("active");
  });

  it("marks Menu on a page that lives in the menu", () => {
    setup("/sounds");
    expect(screen.getByRole("button", { name: "Menu" })).toHaveClass("active");
  });

  it("opens a menu with every other sidebar page and your account, and closes it on a pick", async () => {
    const user = setup("/videos");
    await user.click(screen.getByRole("button", { name: "Menu" }));
    const menu = screen.getByRole("dialog", { name: "Menu" });
    const inMenu = within(menu)
      .getAllByRole("link")
      .map((l) => l.getAttribute("href"));
    const onBar = ["/projects", "/ideas", "/tasks", "/videos"];
    for (const link of NAV.flatMap((g) => g.links)) {
      expect(onBar.includes(link.to) || inMenu.includes(link.to), `${link.label} is reachable on a phone`).toBe(true);
    }
    expect(inMenu).toContain("/account");
    await user.click(within(menu).getByRole("link", { name: "Analytics" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/analytics");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
