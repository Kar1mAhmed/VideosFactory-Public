// A text input in the kit's look (also a range slider: type="range"). Put it in a Field for a label;
// it takes the Field's id, description and invalid state.
import { forwardRef, type InputHTMLAttributes } from "react";
import { useFieldControl } from "./useFieldControl";

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  size?: "md" | "sm";
  invalid?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ size = "md", invalid, className, id, ...rest }, ref) {
  const field = useFieldControl({ id, invalid, "aria-describedby": rest["aria-describedby"], "aria-invalid": rest["aria-invalid"] });
  const look = rest.type === "range" ? "range" : "input";
  return <input ref={ref} className={[look, size === "sm" && "sm", className].filter(Boolean).join(" ")} {...rest} {...field} />;
});
