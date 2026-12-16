// The button. One filled (primary) button per view for the main action; ghost for the rest.
// `pending` shows the click was taken: a spinner at once, further clicks ignored, focus kept.
import { forwardRef, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from "react";
import { Spinner } from "./Spinner";

export type ButtonVariant = "primary" | "ghost" | "soft" | "danger" | "danger-solid";
export type ButtonSize = "md" | "sm";

export interface ButtonStyleProps {
  /** primary: filled ink, the main action · ghost: outlined, secondary · soft: filled grey, quiet · danger: red outline · danger-solid: red fill, the confirm of a destructive dialog. */
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Full width. */
  block?: boolean;
  /** An icon before the label. */
  icon?: ReactNode;
}

export const buttonClass = ({ variant = "primary", size = "md", block }: ButtonStyleProps, extra?: string) =>
  [
    "btn",
    variant === "ghost" && "ghost",
    variant === "soft" && "soft",
    variant === "danger" && "danger",
    variant === "danger-solid" && "danger solid",
    size === "sm" && "sm",
    block && "block",
    extra,
  ]
    .filter(Boolean)
    .join(" ");

export interface ButtonProps extends ButtonStyleProps, ButtonHTMLAttributes<HTMLButtonElement> {
  /** The work this button started is running: shows a spinner and ignores clicks. Pair with useAction. */
  pending?: boolean;
  /** Replaces the label while pending ("Saving…"). Default: the label stays. */
  pendingLabel?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant, size, block, icon, pending = false, pendingLabel, className, type = "button", onClick, children, ...rest },
  ref,
) {
  const click = (e: MouseEvent<HTMLButtonElement>) => {
    if (pending) {
      e.preventDefault();
      return;
    }
    onClick?.(e);
  };
  return (
    <button
      ref={ref}
      type={type}
      className={buttonClass({ variant, size, block }, className)}
      aria-busy={pending || undefined}
      aria-disabled={pending || undefined}
      onClick={click}
      {...rest}
    >
      {pending ? <Spinner size="sm" label={null} className="btn-spinner" /> : icon}
      {pending && pendingLabel !== undefined ? pendingLabel : children}
    </button>
  );
});
