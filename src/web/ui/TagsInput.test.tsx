/// <reference types="@testing-library/jest-dom/vitest" />
// The tags box as a person uses it: Enter or comma adds, no duplicates, × removes.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { TagsInput } from "./TagsInput";

function Tags({ start = [] as string[] }) {
  const [tags, setTags] = useState(start);
  return <TagsInput value={tags} onChange={setTags} placeholder="Add a tag" />;
}

describe("TagsInput", () => {
  it("adds tags on Enter and comma, without duplicates, and removes one", async () => {
    const user = userEvent.setup();
    render(<Tags start={["space"]} />);
    const input = screen.getByPlaceholderText("Add a tag");
    await user.type(input, "ocean{Enter}space,animals,");
    expect(screen.getAllByRole("button", { name: /^Remove / }).map((b) => b.getAttribute("aria-label"))).toEqual([
      "Remove space",
      "Remove ocean",
      "Remove animals",
    ]);
    await user.click(screen.getByRole("button", { name: "Remove ocean" }));
    expect(screen.queryByRole("button", { name: "Remove ocean" })).toBeNull();
  });
});
