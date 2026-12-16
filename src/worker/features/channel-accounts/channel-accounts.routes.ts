// HTTP routes of the channel accounts: the list (every account, or ?project=id), and for admins
// adding, changing and removing one, revealing one password (POST, never cached, logged) and the
// password log. No response but the reveal ever holds a password.
import { Hono } from "hono";
import type { ChannelAccountResultView, ChannelAccountsView, PasswordAuditView, RevealedPasswordView } from "../../../../shared/contracts/channel-accounts";
import type { OkResponse } from "../../../../shared/contracts/common";
import type { AppEnv } from "../../platform/env";
import { readJson } from "../../platform/http";
import { requireAdmin } from "../auth";
import {
  addChannelAccount,
  listChannelAccounts,
  listPasswordAudit,
  removeChannelAccount,
  revealPassword,
  updateChannelAccount,
} from "./channel-accounts.service";
import { channelAccountView, linkableChannelView, passwordAuditEntryView } from "./channel-accounts.view";

export const routes = new Hono<AppEnv>();

const fieldsOf = (b: Record<string, unknown>) => ({
  platform: b.platform,
  channel: b.channel,
  email: b.email,
  username: b.username,
  phone: b.phone,
  notes: b.notes,
  password: b.password,
  projectId: b.projectId,
  socialAccountId: b.socialAccountId,
});

routes.get("/channel-accounts", async (c) => {
  const r = await listChannelAccounts(c.env, c.req.query("project"));
  return c.json({ accounts: r.rows.map(channelAccountView), channels: r.channels.map(linkableChannelView) } satisfies ChannelAccountsView);
});

routes.get("/channel-accounts/audit", requireAdmin, async (c) => {
  const rows = await listPasswordAudit(c.env, c.req.query("project"), c.get("user"));
  return c.json({ entries: rows.map(passwordAuditEntryView) } satisfies PasswordAuditView);
});

routes.post("/channel-accounts", requireAdmin, async (c) => {
  const row = await addChannelAccount(c.env, fieldsOf(await readJson(c)), c.get("user"));
  return c.json({ account: channelAccountView(row) } satisfies ChannelAccountResultView);
});

routes.patch("/channel-accounts/:id", requireAdmin, async (c) => {
  const row = await updateChannelAccount(c.env, c.req.param("id"), fieldsOf(await readJson(c)), c.get("user"));
  return c.json({ account: channelAccountView(row) } satisfies ChannelAccountResultView);
});

routes.delete("/channel-accounts/:id", requireAdmin, async (c) => {
  await removeChannelAccount(c.env, c.req.param("id"), c.get("user"));
  return c.json({ ok: true } satisfies OkResponse);
});

// A POST, so a reveal is never a link that can be prefetched or cached, and each one is logged.
routes.post("/channel-accounts/:id/reveal", requireAdmin, async (c) => {
  const password = await revealPassword(c.env, c.req.param("id"), c.get("user"));
  c.header("Cache-Control", "no-store");
  return c.json({ password } satisfies RevealedPasswordView);
});
