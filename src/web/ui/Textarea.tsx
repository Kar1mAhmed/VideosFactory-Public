// A multi-line text box. `code` switches to the mono editor look (Markdown, JSON). In a Field it
// takes the Field's id, description and invalid state.
import { forwardRef, type TextareaHTMLAttributes } from "react";
import { useFieldControl } from "./useFieldControl";

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  code?: boolean;
  invalid?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea({ code, invalid, className, id, ...rest }, ref) {
  const field = useFieldControl({ id, invalid, "aria-describedby": rest["aria-describedby"], "aria-invalid": rest["aria-invalid"] });
  return <textarea ref={ref} className={["textarea", code && "code", className].filter(Boolean).join(" ")} {...rest} {...field} />;
});
