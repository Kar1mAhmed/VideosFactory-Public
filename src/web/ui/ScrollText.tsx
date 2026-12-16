// A long text shown as it was written (line breaks kept) in a quiet box that scrolls past a set
// height: a video's script, a voiceover's text. Arabic and English lay themselves out (dir auto).
import type { ReactNode } from "react";

export interface ScrollTextProps {
  children: ReactNode;
  /** "tall" lets it grow to half the window (the video dialog's Script tab). */
  size?: "md" | "tall";
}

export function ScrollText({ children, size = "md" }: ScrollTextProps) {
  return (
    <div className={size === "tall" ? "scroll-text tall" : "scroll-text"} dir="auto" tabIndex={0}>
      {children}
    </div>
  );
}
