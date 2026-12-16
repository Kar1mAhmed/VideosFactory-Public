// A long text you mostly read and sometimes edit (a guide, a skill): it opens formatted, with the
// Markdown editor one click away.
import { useState } from "react";
import { wholeNumber, wordCount } from "../lib/format";
import { Markdown } from "./Markdown";
import { Tabs } from "./Tabs";
import { Textarea } from "./Textarea";

export interface MarkdownFieldProps {
  value: string;
  onChange: (v: string) => void;
  label: string;
  placeholder?: string;
  minHeight?: number;
  empty?: string;
}

export function MarkdownField({ value, onChange, label, placeholder, minHeight = 320, empty = "Nothing written yet." }: MarkdownFieldProps) {
  // Until the person picks a view or starts typing, show Read when there is
  // something to read. The text often arrives after the first render.
  const [chosen, setMode] = useState<"read" | "edit" | null>(null);
  const mode = chosen ?? (value.trim() ? "read" : "edit");
  return (
    <div className="md-field">
      <div className="md-bar">
        <Tabs
          label={`${label} view`}
          size="sm"
          value={mode}
          onChange={setMode}
          items={[
            { id: "read", label: "Read" },
            { id: "edit", label: "Edit" },
          ]}
        />
        <span className="small muted">{wholeNumber(wordCount(value))} words</span>
      </div>
      {mode === "edit" ? (
        <Textarea
          code
          aria-label={`${label}, markdown`}
          placeholder={placeholder}
          style={minHeight === 320 ? undefined : { minHeight }}
          value={value}
          onChange={(e) => {
            setMode("edit");
            onChange(e.target.value);
          }}
        />
      ) : value.trim() ? (
        <div className="md-read">
          <Markdown text={value} />
        </div>
      ) : (
        <div className="md-read muted">{empty}</div>
      )}
    </div>
  );
}
