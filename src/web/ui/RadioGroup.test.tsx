/// <reference types="@testing-library/jest-dom/vitest" />
// The radio group: one tab stop, the arrows move and choose, disabled options are skipped.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { RadioGroup } from "./RadioGroup";

function Theme({ start = "light" as string | null }) {
  const [v, setV] = useState(start);
  return (
    <>
      <button>Before</button>
      <RadioGroup
        label="Theme"
        value={v}
        onChange={setV}
        options={[
          { value: "light", label: "Light" },
          { value: "dim", label: "Dim", disabled: true },
          { value: "dark", label: "Dark" },
          { value: "system", label: "Match system" },
        ]}
      />
      <button>After</button>
    </>
  );
}

describe("RadioGroup", () => {
  it("is one tab stop, on the checked option", async () => {
    const user = userEvent.setup();
    render(<Theme start="dark" />);
    screen.getByRole("button", { name: "Before" }).focus();
    await user.tab();
    expect(screen.getByRole("radio", { name: "Dark" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "After" })).toHaveFocus();
  });

  it("moves and chooses with the arrows, skipping disabled options, and wraps", async () => {
    const user = userEvent.setup();
    render(<Theme />);
    await user.click(screen.getByRole("radio", { name: "Light" }));
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Dark" })).toHaveFocus();
    expect(screen.getByRole("radio", { name: "Dark" })).toBeChecked();
    await user.keyboard("{ArrowDown}{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Light" })).toBeChecked();
    await user.keyboard("{End}");
    expect(screen.getByRole("radio", { name: "Match system" })).toBeChecked();
    await user.keyboard("{Home}{ArrowLeft}");
    expect(screen.getByRole("radio", { name: "Match system" })).toHaveFocus();
  });

  it("lets Tab land on the first option when none is checked", async () => {
    const user = userEvent.setup();
    render(<Theme start={null} />);
    screen.getByRole("button", { name: "Before" }).focus();
    await user.tab();
    expect(screen.getByRole("radio", { name: "Light" })).toHaveFocus();
    expect(screen.getByRole("radiogroup", { name: "Theme" })).toBeInTheDocument();
  });
});
