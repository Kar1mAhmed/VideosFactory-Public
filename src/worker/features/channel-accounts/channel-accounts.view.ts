// What the channel accounts send out. The types are in shared/contracts/channel-accounts.ts.
// A view is built from a row that has no password column: only whether one is saved.
import type { ChannelAccountView, LinkableChannelView, PasswordAuditEntryView } from "../../../../shared/contracts/channel-accounts";
import type { SocialAccountRow } from "../publishing";
import type { ChannelAccountRow, PasswordAuditRow } from "./channel-accounts.service";
import { accountLabel } from "./channel-accounts.rules";

export const channelAccountView = (r: ChannelAccountRow): ChannelAccountView => ({
  id: r.id,
  platform: r.platform,
  channel: r.channel,
  email: r.email,
  username: r.username,
  phone: r.phone,
  notes: r.notes,
  hasPassword: r.has_password === 1,
  passwordChangedAt: r.password_changed_at,
  project: r.project_id ? { id: r.project_id, name: r.project_name ?? "Removed project" } : null,
  socialAccount: r.social_account_id
    ? {
        id: r.social_account_id,
        platform: r.social_platform ?? "",
        displayName: r.social_display_name ?? "Removed account",
        status: r.social_status ?? "revoked",
      }
    : null,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export const linkableChannelView = (s: SocialAccountRow): LinkableChannelView => ({
  id: s.id,
  projectId: s.project_id,
  platform: s.platform,
  displayName: s.display_name,
});

export const passwordAuditEntryView = (r: PasswordAuditRow): PasswordAuditEntryView => ({
  id: r.id,
  action: r.action,
  at: r.at,
  user: { id: r.user_id, name: r.user_name ?? "Former member" },
  account: { id: r.account_id, platform: r.platform ?? "other", label: accountLabel(r), projectId: r.project_id },
});
