/// <reference types="@testing-library/jest-dom/vitest" />
// Tabs as a person uses them: named, roving focus, arrows, click, and a track that scrolls to the active tab.
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { Tabs } from "./Tabs";

type Kind = "photo" | "logo" | "texture";

function Kinds({ start = "photo" as Kind }) {
  const [kind, setKind] = useState<Kind>(start);
  return (
    <>
      <Tabs
        label="Kind of image"
        value={kind}
        onChange={setKind}
        items={[
          { id: "photo", label: "Photos", count: 12 },
          { id: "logo", label: "Logos" },
          { id: "texture", label: "Textures" },
        ]}
      />
      <p>Showing {kind}</p>
    </>
  );
}

describe("Tabs", () => {
  it("is a named tab list where only the active tab is in the Tab order", () => {
    render(<Kinds />);
    expect(screen.getByRole("tablist", { name: "Kind of image" })).toBeInTheDocument();
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.getAttribute("tabindex"))).toEqual(["0", "-1", "-1"]);
    expect(screen.getByRole("tab", { name: /Photos/ })).toHaveAttribute("aria-selected", "true");
  });

  it("moves and selects with the arrow keys, wrapping, and with Home and End", async () => {
    const user = userEvent.setup();
    render(<Kinds />);
    await user.tab();
    expect(screen.getByRole("tab", { name: /Photos/ })).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Logos" })).toHaveFocus();
    expect(screen.getByText("Showing logo")).toBeInTheDocument();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(screen.getByText("Showing photo")).toBeInTheDocument();
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByText("Showing texture")).toBeInTheDocument();
    await user.keyboard("{Home}");
    expect(screen.getByText("Showing photo")).toBeInTheDocument();
    await user.keyboard("{End}");
    expect(screen.getByRole("tab", { name: "Textures" })).toHaveFocus();
    expect(screen.getByRole("tab", { name: "Textures" })).toHaveAttribute("tabindex", "0");
  });

  it("selects on click", async () => {
    const user = userEvent.setup();
    render(<Kinds />);
    await user.click(screen.getByRole("tab", { name: "Textures" }));
    expect(screen.getByText("Showing texture")).toBeInTheDocument();
  });

  it("scrolls a narrow track sideways to the active tab", async () => {
    const user = userEvent.setup();
    render(<Kinds />);
    const list = screen.getByRole("tablist");
    // jsdom has no layout: a 100 px track holding 300 px of tabs, each tab 100 px wide.
    Object.defineProperty(list, "clientWidth", { value: 100 });
    Object.defineProperty(list, "scrollWidth", { value: 300 });
    list.getBoundingClientRect = () => ({ left: 0, right: 100 }) as DOMRect;
    screen.getAllByRole("tab").forEach((tab, i) => {
      tab.getBoundingClientRect = () => ({ left: i * 100 - list.scrollLeft, right: (i + 1) * 100 - list.scrollLeft }) as DOMRect;
    });
    await user.click(screen.getByRole("tab", { name: "Textures" }));
    expect(list.scrollLeft).toBe(208);
  });

  it("marks the edge of a scrolling track that has more tabs past it", () => {
    render(<Kinds />);
    const list = screen.getByRole("tablist");
    expect(list).not.toHaveAttribute("data-more");
    Object.defineProperty(list, "clientWidth", { value: 100 });
    Object.defineProperty(list, "scrollWidth", { value: 300 });
    act(() => list.dispatchEvent(new Event("scroll")));
    expect(list).toHaveAttribute("data-more", "end");
    list.scrollLeft = 100;
    act(() => list.dispatchEvent(new Event("scroll")));
    expect(list).toHaveAttribute("data-more", "both");
    list.scrollLeft = 200;
    act(() => list.dispatchEvent(new Event("scroll")));
    expect(list).toHaveAttribute("data-more", "start");
  });
});
