// A native select in the kit's look. Pass `options`, or <option> children for groups. In a Field it
// takes the Field's id, description and invalid state.
import { forwardRef, type ReactNode, type SelectHTMLAttributes } from "react";
import { useFieldControl } from "./useFieldControl";

export interface SelectOption {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "size"> {
  options?: SelectOption[];
  size?: "md" | "sm";
  invalid?: boolean;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({ options, size = "md", invalid, className, children, id, ...rest }, ref) {
  const field = useFieldControl({ id, invalid, "aria-describedby": rest["aria-describedby"], "aria-invalid": rest["aria-invalid"] });
  return (
    <select ref={ref} className={["select", size === "sm" && "sm", className].filter(Boolean).join(" ")} {...rest} {...field}>
      {options?.map((o) => (
        <option key={o.value} value={o.value} disabled={o.disabled}>
          {o.label}
        </option>
      ))}
      {children}
    </select>
  );
});
