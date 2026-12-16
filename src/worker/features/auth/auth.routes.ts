// HTTP routes of auth. Sign-in, first-run setup, invite links, password changes and the theme.
// The routes above requireUser (state, setup, login, logout, invites) are public.
import { Hono } from "hono";
import type { AuthStateView, InviteView, ThemeView } from "../../../../shared/contracts/auth";
import type { OkResponse } from "../../../../shared/contracts/common";
import type { AppEnv } from "../../platform/env";
import { readJson } from "../../platform/http";
import { email, text } from "../../platform/validate";
import { currentUser, endSession, startSession } from "./auth.middleware";
import { acceptInvite, assertSetupOpen, changePassword, findInvite, needsSetup, setTheme, setupAdmin, signIn } from "./auth.service";
import { authStateView, inviteView } from "./auth.view";

const passwordOf = (v: unknown) => (typeof v === "string" ? v : "");

export const publicRoutes = new Hono<AppEnv>();

publicRoutes.get("/auth/state", async (c) => {
  const user = await currentUser(c);
  return c.json(authStateView(await needsSetup(c.env, Boolean(user)), user) satisfies AuthStateView);
});

// First run only: the person holding the setup code creates the admin account.
publicRoutes.post("/auth/setup", async (c) => {
  await assertSetupOpen(c.env);
  const b = await readJson(c);
  const id = await setupAdmin(c.env, { code: text(b.code, 200), name: text(b.name, 80), email: b.email, password: b.password });
  await startSession(c, id);
  return c.json({ ok: true } satisfies OkResponse);
});

publicRoutes.post("/auth/login", async (c) => {
  const b = await readJson(c);
  const id = await signIn(c.env, email(b.email), passwordOf(b.password));
  await startSession(c, id);
  return c.json({ ok: true } satisfies OkResponse);
});

publicRoutes.post("/auth/logout", async (c) => {
  await endSession(c);
  return c.json({ ok: true } satisfies OkResponse);
});

publicRoutes.get("/auth/invite/:token", async (c) => c.json(inviteView(await findInvite(c.env, c.req.param("token"))) satisfies InviteView));

publicRoutes.post("/auth/invite/:token", async (c) => {
  const invite = await findInvite(c.env, c.req.param("token"));
  const b = await readJson(c);
  await acceptInvite(c.env, invite, b.password);
  await startSession(c, invite.user_id);
  return c.json({ ok: true } satisfies OkResponse);
});

export const routes = new Hono<AppEnv>();

routes.post("/auth/password", async (c) => {
  const b = await readJson(c);
  await changePassword(c.env, c.get("user").id, passwordOf(b.current), b.next);
  return c.json({ ok: true } satisfies OkResponse);
});

routes.put("/auth/theme", async (c) => {
  const b = await readJson(c);
  return c.json({ ok: true, theme: await setTheme(c.env, c.get("user").id, b.theme) } satisfies ThemeView);
});
