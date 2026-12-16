// A search box for a list. It types freely and reports the value after a short pause (debounced), so
// a long list does not filter on every key. Escape or × clears it.
import { forwardRef, useEffect, useRef, useState, type InputHTMLAttributes } from "react";
import { Icon } from "./Icon";
import { useFieldControl } from "./useFieldControl";

export interface SearchInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "defaultValue" | "type" | "size"> {
  /** The committed value (from the URL or state). */
  value: string;
  /** Called with the new value after `delay` ms without typing, and at once on clear. */
  onChange: (value: string) => void;
  /** The accessible name, such as "Search sounds". */
  label: string;
  placeholder?: string;
  delay?: number;
  className?: string;
  autoFocus?: boolean;
}

export const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(function SearchInput(
  { value, onChange, label, placeholder, delay = 200, className, id, onKeyDown, ...rest },
  ref,
) {
  const field = useFieldControl({ id, "aria-describedby": rest["aria-describedby"] });
  const [draft, setDraft] = useState(value);
  const latest = useRef(onChange);
  latest.current = onChange;
  const committed = useRef(value);

  // Follow outside changes (Back button, Clear filters) without fighting the person typing.
  useEffect(() => {
    if (value !== committed.current) {
      committed.current = value;
      setDraft(value);
    }
  }, [value]);

  useEffect(() => {
    if (draft === committed.current) return;
    const t = setTimeout(() => {
      committed.current = draft;
      latest.current(draft);
    }, delay);
    return () => clearTimeout(t);
  }, [draft, delay]);

  const clear = () => {
    setDraft("");
    committed.current = "";
    latest.current("");
  };

  return (
    <div className={`search-input${className ? ` ${className}` : ""}`}>
      <span className="search-input-icon">
        <Icon name="search" size={16} />
      </span>
      <input
        ref={ref}
        type="search"
        className="input"
        aria-label={label}
        placeholder={placeholder ?? label}
        {...rest}
        {...field}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          if (e.key === "Escape" && draft) {
            e.stopPropagation();
            clear();
          }
        }}
      />
      {draft ? (
        <button type="button" className="search-input-clear" aria-label="Clear search" onClick={clear}>
          <Icon name="close" size={14} />
        </button>
      ) : null}
    </div>
  );
});
