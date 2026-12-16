// A form field: label above, the control, then help or an error below. The label points at the
// control by id (`htmlFor`); the kit control inside takes that id, and the help or error as its
// description, from the Field (ui/useFieldControl.ts). Help and error sit outside the label, so they
// describe the control without becoming part of its name, and an error is announced when it appears.
import { useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FieldContext, type FieldIds } from "./useFieldControl";

export interface FieldProps {
  label: ReactNode;
  help?: ReactNode;
  /** Shown in red instead of the help, announced, and marks the control invalid. */
  error?: string | null;
  children: ReactNode;
  className?: string;
  /**
   * The children are several controls (a set of choices, a slider with its own switch): the label
   * names them as a group (role="group") instead of pointing at one control.
   */
  group?: boolean;
}

export function Field({ label, help, error, children, className, group }: FieldProps) {
  const base = useId();
  const owner = useRef<string | null>(null);
  const messageId = error || help ? `${base}-message` : undefined;
  // The control's own id when it brings one (useFieldControl adopts it), else the Field's.
  const [ownId, setOwnId] = useState<string | null>(null);
  const ids = useMemo<FieldIds>(
    () => ({ id: ownId ?? `${base}-control`, labelId: `${base}-label`, describedBy: messageId, invalid: Boolean(error), owner, adopt: setOwnId }),
    [base, messageId, error, ownId],
  );
  const box = useRef<HTMLDivElement>(null);
  // A plain <input> or <select> (not a kit control) does not read the context. So that it is still
  // named and described, point it at the label and message here. Controls that already have a name
  // (their own label or aria-label) are left alone. ESLint keeps raw controls out of features.
  useLayoutEffect(() => {
    if (group || owner.current !== null || !box.current) return;
    const el = box.current.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
      'input:not([type="hidden"]):not([type="file"]), select, textarea',
    );
    if (!el) return;
    const ours = el.getAttribute("aria-labelledby") === ids.labelId;
    if (!ours && (el.labels?.length || el.hasAttribute("aria-label") || el.hasAttribute("aria-labelledby"))) return;
    el.setAttribute("aria-labelledby", ids.labelId);
    if (messageId) el.setAttribute("aria-describedby", messageId);
    else el.removeAttribute("aria-describedby");
  });
  const cls = `field${className ? ` ${className}` : ""}`;
  const message = error ? (
    <span id={messageId} className="field-error" role="alert">
      {error}
    </span>
  ) : help ? (
    <span id={messageId} className="help">
      {help}
    </span>
  ) : null;
  if (group)
    return (
      <div className={cls} role="group" aria-labelledby={ids.labelId} aria-describedby={messageId}>
        <span className="label" id={ids.labelId}>
          {label}
        </span>
        {children}
        {message}
      </div>
    );
  return (
    <div className={cls} ref={box}>
      <label className="label" htmlFor={ids.id} id={ids.labelId}>
        {label}
      </label>
      <FieldContext.Provider value={ids}>{children}</FieldContext.Provider>
      {message}
    </div>
  );
}
