// A person's photo, or their initials on a tile colour when they have none (or it fails to load).
import { useEffect, useState } from "react";
import { initials } from "../lib/format";

export interface AvatarProps {
  name: string;
  /** The photo's address; without one (or when it fails to load) the initials show. */
  src?: string | null;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  /** Hide from screen readers when the name is written next to it. */
  decorative?: boolean;
}

export function Avatar({ name, src, size = "md", decorative }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  const photo = src && !failed;
  return (
    <span
      className={`avatar${size === "md" ? "" : ` ${size}`}${photo ? " has-photo" : ""}`}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : name}
      role={decorative ? undefined : "img"}
    >
      {photo ? <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} /> : initials(name)}
    </span>
  );
}
