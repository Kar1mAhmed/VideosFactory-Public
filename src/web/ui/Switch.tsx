// An on/off switch with its label. It takes effect at once (no Save), so put it where the thing is
// listed (DESIGN.md: switch things on and off where they are listed).
// Without `label` it is bare: named by the Field it sits in (it takes the Field's id), or by
// `aria-label` / `aria-labelledby`.
import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";
import { useFieldControl } from "./useFieldControl";

export interface SwitchProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "onChange" | "role"> {
  label?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Hide the label visually (it stays the accessible name). */
  hideLabel?: boolean;
}

export const Switch = forwardRef<HTMLInputElement, SwitchProps>(function Switch({ label, checked, onChange, hideLabel, className, id, ...rest }, ref) {
  const bare = label === undefined;
  // Only a bare switch is named by its Field; one with its own label keeps it.
  const field = useFieldControl({ id, "aria-describedby": rest["aria-describedby"] }, bare);
  const input = (
    <input ref={ref} type="checkbox" role="switch" checked={checked} aria-checked={checked} onChange={(e) => onChange(e.target.checked)} {...rest} {...field} />
  );
  const cls = `switch${className ? ` ${className}` : ""}`;
  if (bare) return <span className={cls}>{input}</span>;
  return (
    <label className={cls}>
      {input}
      <span className={hideLabel ? "sr" : undefined}>{label}</span>
    </label>
  );
});
