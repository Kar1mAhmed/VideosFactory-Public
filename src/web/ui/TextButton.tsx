// A row's title that opens it (a video, a sound) and looks like the title of a link: bold text,
// underlined on hover. It is a button because it opens a dialog, not a page.
import { forwardRef, type ButtonHTMLAttributes } from "react";

export type TextButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

export const TextButton = forwardRef<HTMLButtonElement, TextButtonProps>(function TextButton({ className, type = "button", ...rest }, ref) {
  return <button ref={ref} type={type} className={className ? `text-btn ${className}` : "text-btn"} {...rest} />;
});
