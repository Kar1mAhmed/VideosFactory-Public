// What the channel accounts (/api/channel-accounts) send and take: which email, username, phone
// number and password each channel is signed up with, by project. A password never travels in a
// list or a record: only the admin-only reveal endpoint returns one, and every reveal is logged.
// Pure types and constants, shared by the Worker and the web.

/** The publishing platforms, plus X, Snapchat, Google and anything else. */
export const CHANNEL_ACCOUNT_PLATFORMS = ["youtube", "tiktok", "instagram", "facebook", "x", "snapchat", "google", "other"] as const;
export type ChannelAccountPlatform = (typeof CHANNEL_ACCOUNT_PLATFORMS)[number];

/** What the password log records. */
export const PASSWORD_AUDIT_ACTIONS = ["revealed", "set", "changed", "removed"] as const;
export type PasswordAuditAction = (typeof PASSWORD_AUDIT_ACTIONS)[number];

export const CHANNEL_ACCOUNT_LIMITS = { channel: 200, email: 254, username: 200, phone: 40, notes: 2000, password: 500 } as const;

/** The audit log shows this many entries, newest first. */
export const PASSWORD_AUDIT_LIMIT = 100;

export interface ChannelAccountView {
  id: string;
  platform: ChannelAccountPlatform;
  /** The channel's name or handle. */
  channel: string;
  email: string;
  username: string;
  phone: string;
  notes: string;
  /** A password is saved (reveal it through POST /api/channel-accounts/:id/reveal, admins only). */
  hasPassword: boolean;
  passwordChangedAt: string | null;
  project: { id: string; name: string } | null;
  /** The connected social account it belongs to, if linked. */
  socialAccount: { id: string; platform: string; displayName: string; status: string } | null;
  createdAt: string;
  updatedAt: string;
}

/** A connected social account an account can be linked to. */
export interface LinkableChannelView {
  id: string;
  projectId: string;
  platform: string;
  displayName: string;
}

/** GET /api/channel-accounts(?project=id) */
export interface ChannelAccountsView {
  accounts: ChannelAccountView[];
  channels: LinkableChannelView[];
}

/** POST /api/channel-accounts, PATCH /api/channel-accounts/:id */
export interface ChannelAccountResultView {
  account: ChannelAccountView;
}

/** POST /api/channel-accounts. A password is saved encrypted; omit it to save none. */
export interface NewChannelAccountInput {
  platform: ChannelAccountPlatform;
  channel?: string;
  email?: string;
  username?: string;
  phone?: string;
  notes?: string;
  password?: string;
  projectId?: string | null;
  socialAccountId?: string | null;
}

/** PATCH /api/channel-accounts/:id: only the fields sent change. `password: null` or "" removes it. */
export interface ChannelAccountUpdateInput {
  platform?: ChannelAccountPlatform;
  channel?: string;
  email?: string;
  username?: string;
  phone?: string;
  notes?: string;
  password?: string | null;
  projectId?: string | null;
  socialAccountId?: string | null;
}

/** POST /api/channel-accounts/:id/reveal (admins): the one password, logged. */
export interface RevealedPasswordView {
  password: string;
}

export interface PasswordAuditEntryView {
  id: string;
  action: PasswordAuditAction;
  at: string;
  user: { id: string; name: string };
  account: { id: string; platform: ChannelAccountPlatform; label: string; projectId: string | null };
}

/** GET /api/channel-accounts/audit(?project=id) (admins) */
export interface PasswordAuditView {
  entries: PasswordAuditEntryView[];
}
