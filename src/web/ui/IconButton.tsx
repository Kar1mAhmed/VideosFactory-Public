// A square button with only an icon. `label` is required: it is the accessible name and the tooltip.
// `to` makes it a link (Back); every other prop (onClick, onMouseEnter for a prefetch, aria-*) goes
// to the element either way. `pending` shows a spinner in place of the icon and ignores clicks.
import { forwardRef, type ButtonHTMLAttributes, type MouseEvent, type ReactNode, type Ref } from "react";
import { Link } from "react-router-dom";
import { Spinner } from "./Spinner";

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement | HTMLAnchorElement>, "aria-label"> {
  label: string;
  children: ReactNode;
  size?: "md" | "sm";
  /** plain: no outline until hovered (inside toolbars and dialogs' corners). */
  variant?: "outline" | "plain";
  /** Renders a link to this path instead of a button. */
  to?: string;
  /** The work this button started is running. */
  pending?: boolean;
}

const iconClass = (size: "md" | "sm", variant: "outline" | "plain", extra?: string) =>
  ["icon-btn", size === "sm" && "sm", variant === "plain" && "plain", extra].filter(Boolean).join(" ");

export const IconButton = forwardRef<HTMLButtonElement | HTMLAnchorElement, IconButtonProps>(function IconButton(
  { label, children, size = "md", variant = "outline", to, className, type = "button", title, pending = false, onClick, ...rest },
  ref,
) {
  const click = (e: MouseEvent<HTMLButtonElement | HTMLAnchorElement>) => {
    if (pending) {
      e.preventDefault();
      return;
    }
    onClick?.(e);
  };
  const common = {
    className: iconClass(size, variant, className),
    "aria-label": label,
    title: title ?? label,
    "aria-busy": pending || undefined,
    "aria-disabled": pending || undefined,
    onClick: click,
  };
  const body = pending ? <Spinner size="sm" label={null} className="btn-spinner" /> : children;
  if (to)
    return (
      <Link ref={ref as Ref<HTMLAnchorElement>} to={to} {...rest} {...common}>
        {body}
      </Link>
    );
  return (
    <button ref={ref as Ref<HTMLButtonElement>} type={type} {...rest} {...common}>
      {body}
    </button>
  );
});
