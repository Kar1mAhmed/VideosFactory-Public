// Copies text to the clipboard and says "Copied" for a moment.
import { useCopy } from "../lib/hooks";
import { Button, type ButtonSize, type ButtonVariant } from "./Button";

export interface CopyButtonProps {
  text: string;
  label?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function CopyButton({ text, label = "Copy", variant = "ghost", size = "sm" }: CopyButtonProps) {
  const [done, copy] = useCopy();
  return (
    <Button variant={variant} size={size} aria-live="polite" onClick={() => void copy(text)}>
      {done ? "Copied" : label}
    </Button>
  );
}
