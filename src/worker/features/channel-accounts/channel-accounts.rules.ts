// Pure rules of the channel accounts: what each field may hold, that an account names something
// (a channel, an email or a username), and what a password change is logged as.
import {
  CHANNEL_ACCOUNT_LIMITS,
  CHANNEL_ACCOUNT_PLATFORMS,
  type ChannelAccountPlatform,
  type PasswordAuditAction,
} from "../../../../shared/contracts/channel-accounts";
import { fail } from "../../platform/errors";

const trimmed = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

function capped(v: unknown, max: number, what: string): string {
  const s = trimmed(v);
  if (s.length > max) throw fail(400, `The ${what} is at most ${max} characters.`);
  return s;
}

export function accountPlatform(v: unknown): ChannelAccountPlatform {
  const s = trimmed(v).toLowerCase();
  if (!s) return "other";
  if (!(CHANNEL_ACCOUNT_PLATFORMS as readonly string[]).includes(s)) throw fail(400, `The platform is one of ${CHANNEL_ACCOUNT_PLATFORMS.join(", ")}.`);
  return s as ChannelAccountPlatform;
}

export const accountChannel = (v: unknown): string => capped(v, CHANNEL_ACCOUNT_LIMITS.channel, "channel name");
export const accountUsername = (v: unknown): string => capped(v, CHANNEL_ACCOUNT_LIMITS.username, "username");
export const accountNotes = (v: unknown): string => capped(v, CHANNEL_ACCOUNT_LIMITS.notes, "note");

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** The email ("" when none), lower-cased, or a 400. */
export function accountEmail(v: unknown): string {
  const s = capped(v, CHANNEL_ACCOUNT_LIMITS.email, "email").toLowerCase();
  if (s && !EMAIL.test(s)) throw fail(400, "Enter a valid email address, or leave it empty.");
  return s;
}

const PHONE = /^\+?[0-9 ()./-]{3,}$/;
/** The phone number ("" when none): digits, spaces, + ( ) . / -. */
export function accountPhone(v: unknown): string {
  const s = capped(v, CHANNEL_ACCOUNT_LIMITS.phone, "phone number");
  if (s && !PHONE.test(s)) throw fail(400, "Enter the phone number with digits only (spaces, +, -, and brackets are fine).");
  return s;
}

/** A new password as typed (not trimmed: spaces can be part of it), or null to save none. */
export function accountPassword(v: unknown): string | null {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string") throw fail(400, "The password must be text.");
  if (v.length > CHANNEL_ACCOUNT_LIMITS.password) throw fail(400, `The password is at most ${CHANNEL_ACCOUNT_LIMITS.password} characters.`);
  return v;
}

/** An account must say what it is: a channel name, an email or a username. */
export function assertNamesSomething(a: { channel: string; email: string; username: string }): void {
  if (!a.channel && !a.email && !a.username) throw fail(400, "Give the account a channel name, an email or a username.");
}

/** How a password change is logged: set (none before), changed, or removed. Null when nothing changes. */
export function passwordAuditAction(hadPassword: boolean, next: string | null): PasswordAuditAction | null {
  if (next === null) return hadPassword ? "removed" : null;
  return hadPassword ? "changed" : "set";
}

/** The account's name for a log line or the audit list: the channel, else the username, else the email. */
export const accountLabel = (a: { channel: string | null; username: string | null; email: string | null }): string =>
  a.channel || a.username || a.email || "Account";

const PLATFORM_NAMES: Record<ChannelAccountPlatform, string> = {
  youtube: "YouTube",
  tiktok: "TikTok",
  instagram: "Instagram",
  facebook: "Facebook",
  x: "X",
  snapchat: "Snapchat",
  google: "Google",
  other: "",
};

/** The account as the activity feed names it: the platform and the channel, never an email or a username (Claude reads the feed). */
export function activityName(a: { platform: ChannelAccountPlatform; channel: string }): string {
  const platform = PLATFORM_NAMES[a.platform];
  return `${platform ? `${platform} ` : ""}account${a.channel ? ` “${a.channel}”` : ""}`;
}
