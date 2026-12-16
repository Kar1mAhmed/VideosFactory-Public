/// <reference types="@testing-library/jest-dom/vitest" />
// The table: sorting by header, labels for the card layout, row clicks that spare links.
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Table, type Column } from "./Table";

interface Row {
  id: string;
  name: string;
  views: number | null;
}
const rows: Row[] = [
  { id: "a", name: "Beta", views: 10 },
  { id: "b", name: "alpha", views: null },
  { id: "c", name: "Gamma", views: 300 },
];
const columns: Column<Row>[] = [
  { id: "name", header: "Name", main: true, cell: (r) => <a href={`#${r.id}`}>{r.name}</a>, sortValue: (r) => r.name },
  { id: "views", header: "Views", numeric: true, cell: (r) => r.views ?? "–", sortValue: (r) => r.views },
];
const names = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((r) => within(r).getAllByRole("cell")[0].textContent);

describe("Table", () => {
  it("sorts by a header, toggles the direction, keeps unknown values last, and says how it is sorted", async () => {
    const user = userEvent.setup();
    render(<Table caption="Videos" rows={rows} columns={columns} rowKey={(r) => r.id} />);
    expect(names()).toEqual(["Beta", "alpha", "Gamma"]);
    await user.click(screen.getByRole("button", { name: /Views/ }));
    expect(names()).toEqual(["Beta", "Gamma", "alpha"]);
    expect(screen.getByRole("columnheader", { name: /Views/ })).toHaveAttribute("aria-sort", "ascending");
    await user.click(screen.getByRole("button", { name: /Views/ }));
    expect(names()).toEqual(["Gamma", "Beta", "alpha"]);
    await user.click(screen.getByRole("button", { name: /Name/ }));
    expect(names()).toEqual(["alpha", "Beta", "Gamma"]);
  });

  it("labels cells for the narrow card layout, and a click on a link inside a row is not a row click", async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    render(<Table caption="Videos" rows={rows} columns={columns} rowKey={(r) => r.id} onRowClick={onRowClick} />);
    expect(screen.getAllByRole("cell")[1]).toHaveAttribute("data-label", "Views");
    await user.click(screen.getByRole("link", { name: "Beta" }));
    expect(onRowClick).not.toHaveBeenCalled();
    await user.click(screen.getAllByRole("cell")[1]);
    expect(onRowClick).toHaveBeenCalledWith(rows[0]);
  });
});
