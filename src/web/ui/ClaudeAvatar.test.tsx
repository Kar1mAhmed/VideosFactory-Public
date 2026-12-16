/// <reference types="@testing-library/jest-dom/vitest" />
// The Claude avatar: the Claude mark, with the photo of the person the session works for as a badge.
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ClaudeAvatar } from "./ClaudeAvatar";

describe("ClaudeAvatar", () => {
  it("is named Claude, for the person it works for, with their photo on the corner", () => {
    const { container } = render(<ClaudeAvatar owner={{ name: "Ada Lovelace", src: "/api/users/usr_a/avatar?v=1" }} />);
    expect(screen.getByRole("img", { name: "Claude for Ada Lovelace" })).toBeInTheDocument();
    expect(container.querySelector(".claude-avatar-owner img")).toHaveAttribute("src", "/api/users/usr_a/avatar?v=1");
  });

  it("is plain Claude without an owner, and drops the badge at the smallest size", () => {
    const { container, rerender } = render(<ClaudeAvatar />);
    expect(screen.getByRole("img", { name: "Claude" })).toBeInTheDocument();
    rerender(<ClaudeAvatar size="xs" owner={{ name: "Ada" }} decorative />);
    expect(container.querySelector(".claude-avatar-owner")).toBeNull();
    expect(screen.queryByRole("img")).toBeNull();
  });
});
