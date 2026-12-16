/// <reference types="@testing-library/jest-dom/vitest" />
// What a page shows for a query: skeleton, error, empty, data, and data with a failed refresh.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { QueryState } from "./QueryState";

const show = (query: { data: string[] | undefined; error: string | null; reload?: () => void }) =>
  render(
    <QueryState query={{ reload: () => {}, ...query }} skeleton={<p>Loading</p>} isEmpty={(d) => !d.length} empty={<p>Nothing yet</p>}>
      {(list) => <p>{list.join(", ")}</p>}
    </QueryState>,
  );

describe("QueryState", () => {
  it("shows the skeleton until the first answer", () => {
    show({ data: undefined, error: null });
    expect(screen.getByText("Loading")).toBeInTheDocument();
  });

  it("shows the error with a way to try again when nothing was loaded", async () => {
    const reload = vi.fn();
    show({ data: undefined, error: "The server did not answer.", reload });
    expect(screen.getByRole("alert")).toHaveTextContent("The server did not answer.");
    await userEvent.setup().click(screen.getByRole("button", { name: "Try again" }));
    expect(reload).toHaveBeenCalledOnce();
  });

  it("shows the empty state or the data", () => {
    const { unmount } = show({ data: [], error: null });
    expect(screen.getByText("Nothing yet")).toBeInTheDocument();
    unmount();
    show({ data: ["a", "b"], error: null });
    expect(screen.getByText("a, b")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps the loaded data on screen and says so when a refresh fails", async () => {
    const reload = vi.fn();
    show({ data: ["a", "b"], error: "You are offline.", reload });
    expect(screen.getByText("a, b")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Could not refresh: You are offline.");
    await userEvent.setup().click(screen.getByRole("button", { name: "Try again" }));
    expect(reload).toHaveBeenCalledOnce();
  });
});
