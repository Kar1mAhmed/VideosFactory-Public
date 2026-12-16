/// <reference types="@testing-library/jest-dom/vitest" />
// The disclosure as a person uses it: a named button that says whether it is open and opens a
// region named after it; the keyboard works because it is a real button.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Disclosure } from "./Disclosure";

describe("Disclosure", () => {
  it("starts closed, opens a labelled region and closes again", async () => {
    const user = userEvent.setup();
    render(
      <Disclosure summary={<strong>YouTube</strong>}>
        <p>Posted on two channels</p>
      </Disclosure>,
    );
    const button = screen.getByRole("button", { name: "YouTube" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Posted on two channels")).toBeNull();

    await user.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    const region = screen.getByRole("region", { name: "YouTube" });
    expect(region).toHaveTextContent("Posted on two channels");
    expect(button).toHaveAttribute("aria-controls", region.id);

    button.focus();
    await user.keyboard("{Enter}");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("can start open, and carries its variant and classes", () => {
    const { container } = render(
      <Disclosure summary="Guide" defaultOpen variant="row" className="prow v-fail">
        <p>Body</p>
      </Disclosure>,
    );
    expect(screen.getByRole("region", { name: "Guide" })).toBeInTheDocument();
    expect(container.firstChild).toHaveClass("disclosure", "row", "open", "prow", "v-fail");
  });
});
