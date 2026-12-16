// A link that looks like a button (ui/Button.tsx's look): for an action that goes to another page.
import { forwardRef } from "react";
import { Link, type LinkProps } from "react-router-dom";
import { buttonClass, type ButtonStyleProps } from "./Button";

export interface LinkButtonProps extends ButtonStyleProps, Omit<LinkProps, "className"> {
  className?: string;
}

export const LinkButton = forwardRef<HTMLAnchorElement, LinkButtonProps>(function LinkButton(
  { variant, size, block, icon, className, children, ...rest },
  ref,
) {
  return (
    <Link ref={ref} className={buttonClass({ variant, size, block }, className)} {...rest}>
      {icon}
      {children}
    </Link>
  );
});
