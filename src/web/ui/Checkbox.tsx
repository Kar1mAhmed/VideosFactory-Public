// A checkbox with its label. For a setting that is on or off, use Switch.
// Without `label` it is bare: named by the Field it sits in, or by `aria-label`.
import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";
import { useFieldControl } from "./useFieldControl";

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "onChange"> {
  label?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox({ label, checked, onChange, className, id, ...rest }, ref) {
  const bare = label === undefined;
  const field = useFieldControl({ id, "aria-describedby": rest["aria-describedby"] }, bare);
  const input = <input ref={ref} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} {...rest} {...field} />;
  const cls = `checkbox${className ? ` ${className}` : ""}`;
  if (bare) return <span className={cls}>{input}</span>;
  return (
    <label className={cls}>
      {input}
      <span>{label}</span>
    </label>
  );
});
