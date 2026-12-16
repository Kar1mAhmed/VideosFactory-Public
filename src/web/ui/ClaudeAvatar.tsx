// Claude as an author: the Claude mark on its own tile, so a session's words never look like a
// person's. With `owner`, the photo (or initials) of the person the session works for sits on its
// corner as a small badge, so you still see whose session it was.
import { Avatar } from "./Avatar";

export interface ClaudeAvatarProps {
  /** The person the Claude session works for; shown as a badge on the corner. */
  owner?: { name: string; src?: string | null } | null;
  size?: "xs" | "sm" | "md";
  /** What a screen reader hears ("Claude for Ada"); leave out with `decorative`. */
  label?: string;
  /** Hide from screen readers when the author is written next to it. */
  decorative?: boolean;
}

/** Eight rounded rays, long and short: a generic spark, read as "Claude" next to the word. */
const RAYS: Array<[number, number]> = [
  [0, 20],
  [45, 15],
  [90, 20],
  [135, 15],
];

function ClaudeMark() {
  return (
    <svg className="claude-mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {RAYS.map(([turn, length]) => (
        <rect key={turn} x="10.5" y={12 - length / 2} width="3" height={length} rx="1.5" transform={`rotate(${turn} 12 12)`} />
      ))}
    </svg>
  );
}

export function ClaudeAvatar({ owner, size = "md", label, decorative }: ClaudeAvatarProps) {
  return (
    <span
      className={`claude-avatar${size === "md" ? "" : ` ${size}`}`}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : (label ?? (owner ? `Claude for ${owner.name}` : "Claude"))}
      role={decorative ? undefined : "img"}
    >
      <span className="claude-avatar-tile">
        <ClaudeMark />
      </span>
      {owner && size !== "xs" ? (
        <span className="claude-avatar-owner">
          <Avatar name={owner.name} src={owner.src} size="xs" decorative />
        </span>
      ) : null}
    </span>
  );
}
