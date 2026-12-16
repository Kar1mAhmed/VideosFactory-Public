/// <reference types="@testing-library/jest-dom/vitest" />
// The avatar: a photo when there is one, the initials when there is none or it fails to load.
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Avatar } from "./Avatar";

describe("Avatar", () => {
  it("shows the initials without a photo", () => {
    render(<Avatar name="Ada Lovelace" />);
    expect(screen.getByRole("img", { name: "Ada Lovelace" })).toHaveTextContent("AL");
  });

  it("shows the photo when there is one", () => {
    const { container } = render(<Avatar name="Ada Lovelace" src="/api/users/usr_a/avatar?v=1" />);
    expect(container.querySelector("img")).toHaveAttribute("src", "/api/users/usr_a/avatar?v=1");
    expect(screen.getByRole("img", { name: "Ada Lovelace" })).not.toHaveTextContent("AL");
  });

  it("falls back to the initials when the photo fails to load", () => {
    const { container } = render(<Avatar name="Ada Lovelace" src="/broken" />);
    fireEvent.error(container.querySelector("img") as HTMLImageElement);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByRole("img", { name: "Ada Lovelace" })).toHaveTextContent("AL");
  });
});
