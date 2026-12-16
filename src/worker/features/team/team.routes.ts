// HTTP routes of team. The team page: list people, add someone with an invite link, change a role or
// deactivate someone, and profile photos. Changes are admin-only, except that everyone may set,
// replace or remove their own photo (auth's setAvatar decides).
import { Hono } from "hono";
import type { OkResponse } from "../../../../shared/contracts/common";
import type { AvatarView, InviteLinkView, NewCreatorView, NewUserView, TeamListView } from "../../../../shared/contracts/team";
import { type AppEnv, actorOf } from "../../platform/env";
import { readJson } from "../../platform/http";
import { text } from "../../platform/validate";
import { avatarUrl, getAvatarKey, removeAvatar, requireAdmin, serveAvatarFile, setAvatar } from "../auth";
import { addCreator, addMember, listTeam, newInviteLink, setCreatorClaudeAccess, setCreatorPassword, updateMember } from "./team.service";
import { inviteUrl, teamUserView } from "./team.view";

export const routes = new Hono<AppEnv>();

const originOf = (c: { req: { url: string } }) => new URL(c.req.url).origin;

routes.get("/users", async (c) => {
  return c.json({ users: (await listTeam(c.env)).map(teamUserView) } satisfies TeamListView);
});

routes.post("/users", requireAdmin, async (c) => {
  const b = await readJson(c);
  const { id, token } = await addMember(c.env, { name: text(b.name, 80), email: b.email, role: b.role }, actorOf(c.get("user")));
  return c.json({ id, inviteUrl: inviteUrl(originOf(c), token) } satisfies NewUserView);
});

// A creator: the admin chooses the email and password, and the creator signs in with them.
routes.post("/creators", requireAdmin, async (c) => {
  const b = await readJson(c);
  const id = await addCreator(c.env, { name: text(b.name, 80), email: b.email, password: b.password }, actorOf(c.get("user")));
  return c.json({ id } satisfies NewCreatorView);
});

routes.post("/users/:id/password", requireAdmin, async (c) => {
  await setCreatorPassword(c.env, c.req.param("id"), (await readJson(c)).password, actorOf(c.get("user")));
  return c.json({ ok: true } satisfies OkResponse);
});

// Whether a creator may use Claude: their own access tokens and the MCP server.
routes.put("/users/:id/claude-access", requireAdmin, async (c) => {
  await setCreatorClaudeAccess(c.env, c.req.param("id"), (await readJson(c)).on, actorOf(c.get("user")));
  return c.json({ ok: true } satisfies OkResponse);
});

routes.post("/users/:id/invite", requireAdmin, async (c) => {
  const token = await newInviteLink(c.env, c.req.param("id"), actorOf(c.get("user")));
  return c.json({ inviteUrl: inviteUrl(originOf(c), token) } satisfies InviteLinkView);
});

routes.patch("/users/:id", requireAdmin, async (c) => {
  const b = await readJson(c);
  await updateMember(c.env, c.req.param("id"), { name: text(b.name, 80), role: b.role, isActive: b.isActive });
  return c.json({ ok: true } satisfies OkResponse);
});

routes.get("/users/:id/avatar", async (c) => serveAvatarFile(c.env, await getAvatarKey(c.env, c.req.param("id"))));

routes.post("/users/:id/avatar", async (c) => {
  const id = c.req.param("id");
  const key = await setAvatar(c.env, { userId: id, bytes: await c.req.arrayBuffer(), contentType: c.req.header("content-type") ?? "" }, c.get("user"));
  return c.json({ ok: true, avatarUrl: avatarUrl(id, key) } satisfies AvatarView);
});

routes.delete("/users/:id/avatar", async (c) => {
  await removeAvatar(c.env, c.req.param("id"), c.get("user"));
  return c.json({ ok: true, avatarUrl: null } satisfies AvatarView);
});
