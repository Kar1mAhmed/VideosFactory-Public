// The words for the community's enums and authors.
import type { CommunityAuthorView, CommunityLinkKind } from "../../../../shared/contracts/community";

export const LINK_LABEL: Record<CommunityLinkKind, string> = { video: "Video", script: "Script" };

/**
 * How an author is named. A person is their name. A Claude session is "Claude", with the person its
 * token works for ("for Ada") or, without one, the token's name ("on Render box") as the second line, so a session's
 * post never reads as the person's own.
 */
export function authorLines(author: CommunityAuthorView): { name: string; detail: string | null; label: string } {
  if (author.kind !== "claude") return { name: author.name, detail: null, label: author.name };
  const detail = author.userId ? `for ${author.name}` : author.tokenName ? `on ${author.tokenName}` : null;
  return { name: "Claude", detail, label: detail ? `Claude ${detail}` : "Claude" };
}
