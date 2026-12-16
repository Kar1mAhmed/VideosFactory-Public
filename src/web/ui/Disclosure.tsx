// A part that opens and closes under a one-line summary: a button (aria-expanded) and the region it
// controls. "card" is an outlined box on its own (a guide, the script notes); "row" is one row of a
// bordered list (a platform's posts or checks). Closed, the body is not rendered.
import { useId, useState, type ReactNode } from "react";
import { Icon } from "./Icon";

export interface DisclosureProps {
  /** The always-visible line inside the button: a title, a short summary, chips. */
  summary: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
  variant?: "card" | "row";
  /** Extra classes on the outer element (a state colour). */
  className?: string;
}

export function Disclosure({ summary, children, defaultOpen = false, variant = "card", className }: DisclosureProps) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div className={["disclosure", variant, open && "open", className].filter(Boolean).join(" ")}>
      <button type="button" id={`${id}-head`} className="disclosure-head" aria-expanded={open} aria-controls={`${id}-body`} onClick={() => setOpen((o) => !o)}>
        {summary}
        <Icon name="chevronDown" size={14} className="disclosure-chev" />
      </button>
      {open ? (
        <div className="disclosure-body" id={`${id}-body`} role="region" aria-labelledby={`${id}-head`}>
          {children}
        </div>
      ) : null}
    </div>
  );
}
