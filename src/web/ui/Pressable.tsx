// A button with no look of its own, for a whole thing that is pressed: an image card, a thumbnail,
// a file in a list, a count tile. It is a real <button type="button"> with the kit's focus ring and
// press feedback; the feature's class gives the rest of the look. For text actions use Button, for a
// title that opens something use TextButton.
import { forwardRef, type ButtonHTMLAttributes } from "react";

export type PressableProps = ButtonHTMLAttributes<HTMLButtonElement>;

export const Pressable = forwardRef<HTMLButtonElement, PressableProps>(function Pressable({ className, type = "button", ...rest }, ref) {
  return <button ref={ref} type={type} className={className ? `pressable ${className}` : "pressable"} {...rest} />;
});
