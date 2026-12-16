// A colour swatch that opens the browser's colour picker (a palette entry, a brand colour). In a
// Field it takes the Field's id; elsewhere give it an `aria-label`.
import { forwardRef, type InputHTMLAttributes } from "react";
import { useFieldControl } from "./useFieldControl";

export type ColorInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type">;

export const ColorInput = forwardRef<HTMLInputElement, ColorInputProps>(function ColorInput({ className, id, ...rest }, ref) {
  const field = useFieldControl({ id, "aria-describedby": rest["aria-describedby"] });
  return <input ref={ref} type="color" className={className ? `swatch ${className}` : "swatch"} {...rest} {...field} />;
});
