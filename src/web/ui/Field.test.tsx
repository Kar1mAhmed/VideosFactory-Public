/// <reference types="@testing-library/jest-dom/vitest" />
// A form field: the label names its control, help shows below, an error replaces the help.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { Checkbox } from "./Checkbox";
import { Field } from "./Field";
import { Input } from "./Input";
import { Select } from "./Select";
import { Switch } from "./Switch";
import { TagsInput } from "./TagsInput";
import { Textarea } from "./Textarea";

describe("Field", () => {
  it("names its control by the label alone and describes it with the help", () => {
    render(
      <Field label="Name" help="Shown to viewers">
        <Input />
      </Field>,
    );
    const box = screen.getByRole("textbox", { name: "Name" });
    expect(box).toHaveAccessibleDescription("Shown to viewers");
    expect(box).not.toHaveAttribute("aria-invalid");
  });

  it("shows the error instead of the help, announced, and marks the control invalid", () => {
    render(
      <Field label="Name" help="Shown to viewers" error="Give it a name.">
        <Input />
      </Field>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Give it a name.");
    expect(screen.queryByText("Shown to viewers")).toBeNull();
    const box = screen.getByRole("textbox", { name: "Name" });
    expect(box).toHaveAccessibleDescription("Give it a name.");
    expect(box).toHaveAttribute("aria-invalid", "true");
  });

  it("points its label at a control that brings its own id", () => {
    render(
      <Field label="Current password" help="The one you sign in with.">
        <Input id="pw-current" type="password" />
      </Field>,
    );
    const box = document.getElementById("pw-current");
    expect(box).toHaveAccessibleName("Current password");
    expect(box).toHaveAccessibleDescription("The one you sign in with.");
  });

  it("names every kit control", () => {
    render(
      <>
        <Field label="Notes">
          <Textarea />
        </Field>
        <Field label="Kind">
          <Select options={[{ value: "a", label: "A" }]} />
        </Field>
        <Field label="Loop">
          <Switch checked={false} onChange={() => {}} />
        </Field>
        <Field label="Size">
          <Input type="range" />
        </Field>
      </>,
    );
    expect(screen.getByRole("textbox", { name: "Notes" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Kind" })).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Loop" })).toBeInTheDocument();
    expect(screen.getByRole("slider", { name: "Size" })).toBeInTheDocument();
  });

  it("gives its id to one control only: a labelled checkbox keeps its own name", () => {
    render(
      <Field label="Speed">
        <Checkbox label="Automatic" checked={false} onChange={() => {}} />
        <Input type="range" />
      </Field>,
    );
    expect(screen.getByRole("checkbox", { name: "Automatic" })).toBeInTheDocument();
    expect(screen.getByRole("slider", { name: "Speed" })).toBeInTheDocument();
  });

  it("still names and describes a plain input that does not read the Field", () => {
    render(
      <Field label="Stability" help="Lower is more expressive.">
        <span>
          <input type="range" />
        </span>
      </Field>,
    );
    expect(screen.getByRole("slider", { name: "Stability" })).toHaveAccessibleDescription("Lower is more expressive.");
  });

  it("focuses a TagsInput's text box when its label is clicked, and removes no tag", async () => {
    const user = userEvent.setup();
    function Tags() {
      const [tags, setTags] = useState(["space", "ocean"]);
      return (
        <Field label="Tags">
          <TagsInput value={tags} onChange={setTags} />
        </Field>
      );
    }
    render(<Tags />);
    await user.click(screen.getByText("Tags"));
    expect(screen.getByRole("textbox", { name: "Tags" })).toHaveFocus();
    expect(screen.getAllByRole("button", { name: /^Remove / })).toHaveLength(2);
  });
});
