// What auth sends out: the signed-in user's own record (with the link to their photo), the setup state and who an invite
// link is for. The types are in shared/contracts/auth.ts.
import type { AuthStateView, InviteView, SessionUserView } from "../../../../shared/contracts/auth";
import { hasClaudeAccess } from "../../platform/env";
import type { OpenInviteRow, SessionUserRow } from "./auth.service";
import { avatarUrl } from "./avatars.rules";

const sessionUserView = (u: SessionUserRow): SessionUserView => ({
  id: u.id,
  email: u.email,
  name: u.name,
  role: u.role,
  kind: u.kind,
  is_active: u.is_active,
  has_password: u.has_password,
  created_at: u.created_at,
  theme: u.theme,
  avatarUrl: avatarUrl(u.id, u.avatar_key),
  claudeAccess: hasClaudeAccess(u),
});

export const authStateView = (needsSetup: boolean, user: SessionUserRow | null): AuthStateView => ({ needsSetup, user: user ? sessionUserView(user) : null });

export const inviteView = (i: OpenInviteRow): InviteView => ({ name: i.name, email: i.email, purpose: i.purpose });
