// The browser's file chooser, kept out of sight: a visible Button or tile calls `.click()` on it
// (through the forwarded ref). It still needs an accessible name (`aria-label`) for assistive tech.
import { forwardRef, type InputHTMLAttributes } from "react";

export type FileInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type">;

export const FileInput = forwardRef<HTMLInputElement, FileInputProps>(function FileInput({ className, ...rest }, ref) {
  return <input ref={ref} type="file" tabIndex={-1} className={className ? `sr ${className}` : "sr"} {...rest} />;
});
