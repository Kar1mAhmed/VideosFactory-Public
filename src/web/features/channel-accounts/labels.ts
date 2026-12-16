// What the account platforms and the password log's actions are called.
import type { ChannelAccountPlatform, PasswordAuditAction } from "../../../../shared/contracts/channel-accounts";
import type { StatusTone } from "../../ui";

export const PLATFORM_WORDS: Record<ChannelAccountPlatform, string> = {
  youtube: "YouTube",
  tiktok: "TikTok",
  instagram: "Instagram",
  facebook: "Facebook",
  x: "X",
  snapchat: "Snapchat",
  google: "Google",
  other: "Other",
};

export const AUDIT_WORDS: Record<PasswordAuditAction, { label: string; tone: StatusTone }> = {
  revealed: { label: "Revealed", tone: "info" },
  set: { label: "Saved", tone: "ok" },
  changed: { label: "Changed", tone: "warn" },
  removed: { label: "Removed", tone: "neutral" },
};
