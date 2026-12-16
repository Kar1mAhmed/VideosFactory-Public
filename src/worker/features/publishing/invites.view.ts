// A connect link as an admin sees it: never its secret (ConnectLinkView in shared/contracts/publishing.ts).
import type { ConnectLinkView } from "../../../../shared/contracts/publishing";
import type { InviteRow } from "./invites.repo";

export const connectLinkView = (r: InviteRow): ConnectLinkView => ({
  id: r.id,
  projectId: r.project_id,
  projectName: r.project_name ?? "",
  platform: r.platform,
  label: r.label,
  createdBy: r.created_by,
  createdAt: r.created_at,
  expiresAt: r.expires_at,
  revokedAt: r.revoked_at,
  useCount: r.use_count,
  lastUsedAt: r.last_used_at,
  active: !r.revoked_at && Date.parse(r.expires_at) > Date.now(),
});
