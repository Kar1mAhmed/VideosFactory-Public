/// <reference types="@testing-library/jest-dom/vitest" />
// URL state: several keys in one change, two changes in a row, defaults left out of the URL.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { useUrlFields } from "./useUrlFields";
import { useUrlState } from "./useUrlState";

function Probe() {
  const [url, set] = useUrlFields({ q: "", sort: "new", page: "1" });
  const loc = useLocation();
  return (
    <>
      <output data-testid="values">{`${url.q}|${url.sort}|${url.page}`}</output>
      <output data-testid="search">{loc.search}</output>
      <button onClick={() => set({ q: "drum", page: "1" })}>Search</button>
      <button onClick={() => set({ sort: "name", page: "3" })}>Both</button>
      <button onClick={() => set({ q: "", sort: "new" })}>Clear</button>
      <button
        onClick={() => {
          set({ q: "bird" });
          set({ sort: "name" });
        }}
      >
        Two in a row
      </button>
    </>
  );
}

function OneValue() {
  const [tab, setTab] = useUrlState("tab", "all");
  const loc = useLocation();
  return (
    <>
      <output data-testid="tab">{tab}</output>
      <output data-testid="search">{loc.search}</output>
      <button onClick={() => setTab("mine")}>Mine</button>
      <button onClick={() => setTab("all")}>All</button>
    </>
  );
}

describe("useUrlFields", () => {
  it("reads defaults, writes several keys in one change and leaves defaults out", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/sounds?q=bell&page=2"]}>
        <Probe />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("values")).toHaveTextContent("bell|new|2");
    await user.click(screen.getByText("Search"));
    expect(screen.getByTestId("search")).toHaveTextContent("?q=drum");
    await user.click(screen.getByText("Both"));
    expect(screen.getByTestId("values")).toHaveTextContent("drum|name|3");
    await user.click(screen.getByText("Clear"));
    expect(screen.getByTestId("search")).toHaveTextContent("?page=3");
  });

  it("keeps both of two changes made one after the other in one handler", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/sounds?keep=1"]}>
        <Probe />
      </MemoryRouter>,
    );
    await user.click(screen.getByText("Two in a row"));
    expect(screen.getByTestId("values")).toHaveTextContent("bird|name|1");
    expect(screen.getByTestId("search")).toHaveTextContent("?keep=1&q=bird&sort=name");
  });
});

describe("useUrlState", () => {
  it("reads and writes one value, leaving the default out of the URL", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/ideas"]}>
        <OneValue />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("tab")).toHaveTextContent("all");
    await user.click(screen.getByText("Mine"));
    expect(screen.getByTestId("search")).toHaveTextContent("?tab=mine");
    await user.click(screen.getByText("All"));
    expect(screen.getByTestId("search")).toBeEmptyDOMElement();
  });
});
