// A list of short tags: type and press Enter or a comma to add, × to remove. No duplicates.
// In a Field the text box takes the Field's id, so the label focuses it (and never presses a ×).
// Other input attributes (disabled, aria-*, name) go to the text box.
import { forwardRef, useState, type InputHTMLAttributes } from "react";
import { useFieldControl } from "./useFieldControl";

export interface TagsInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "defaultValue"> {
  value: string[];
  onChange: (value: string[]) => void;
  /** The input's accessible name when it is not inside a Field. */
  label?: string;
  invalid?: boolean;
}

export const TagsInput = forwardRef<HTMLInputElement, TagsInputProps>(function TagsInput(
  { value, onChange, placeholder, label, invalid, id, className, disabled, onBlur, onKeyDown, ...rest },
  ref,
) {
  const [draft, setDraft] = useState("");
  const field = useFieldControl({ id, invalid, "aria-describedby": rest["aria-describedby"], "aria-invalid": rest["aria-invalid"] });
  const add = () => {
    const parts = draft
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length) onChange([...new Set([...value, ...parts])]);
    setDraft("");
  };
  return (
    <div className={`tags-input${className ? ` ${className}` : ""}`}>
      {value.length ? (
        <div className="tag-list">
          {value.map((t) => (
            <span key={t} className="tag">
              {t}
              <button type="button" aria-label={`Remove ${t}`} disabled={disabled} onClick={() => onChange(value.filter((x) => x !== t))}>
                ×
              </button>
            </span>
          ))}
        </div>
      ) : null}
      <input
        ref={ref}
        className="input"
        value={draft}
        aria-label={label}
        placeholder={placeholder ?? "Type and press Enter"}
        disabled={disabled}
        {...rest}
        {...field}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={(e) => {
          add();
          onBlur?.(e);
        }}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          if (e.defaultPrevented) return;
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            add();
          }
        }}
      />
    </div>
  );
});
