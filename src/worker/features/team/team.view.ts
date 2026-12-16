// What team sends out: one person as the team page lists them, and the invite link a person
// opens. The types are in shared/contracts/team.ts.
import type { TeamUserView } from "../../../../shared/contracts/team";
import { hasClaudeAccess } from "../../platform/env";
import { type UserRow, avatarUrl } from "../auth";

export const teamUserView = (u: UserRow): TeamUserView => ({
  id: u.id,
  email: u.email,
  name: u.name,
  role: u.role,
  kind: u.kind,
  is_active: u.is_active,
  has_password: u.has_password,
  created_at: u.created_at,
  avatarUrl: avatarUrl(u.id, u.avatar_key),
  claudeAccess: hasClaudeAccess(u),
});

/** The page of this site where an invite or reset secret is used. */
export const inviteUrl = (origin: string, token: string): string => `${origin}/invite/${token}`;
