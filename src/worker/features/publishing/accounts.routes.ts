// HTTP routes of social accounts and connect links: list, add by hand, store pasted tokens, read a
// TikTok account's posting options,
// move to another project, disconnect; create, list and revoke connect links (admins).
import { Hono } from "hono";
import type { OkResponse } from "../../../../shared/contracts/common";
import type {
  ConnectLinkCreated,
  ConnectLinkListResponse,
  SocialAccountResponse,
  SocialAccountsResponse,
  TikTokCreatorResponse,
} from "../../../../shared/contracts/publishing";
import { type AppEnv, actorOf, creatorOf } from "../../platform/env";
import { readJson } from "../../platform/http";
import { optionalNumber, optionalString, text } from "../../platform/validate";
import { requireAdmin, requireAdminOrCreator } from "../auth";
import { ownedProjectIds } from "../projects";
import { createProjectConnectLink, listConnectLinks, revokeConnectLink } from "./invites.service";
import { connectLinkView } from "./invites.view";
import {
  addSocialAccount,
  disconnectSocialAccount,
  moveSocialAccountToProject,
  saveSocialTokens,
  socialAccountsOverview,
  tiktokCreatorOf,
} from "./social.service";
import { socialAccountView, socialAccountsResponse } from "./social.view";

export const accountRoutes = new Hono<AppEnv>();

accountRoutes.get("/social-accounts", async (c) =>
  c.json(
    socialAccountsResponse(
      await socialAccountsOverview(c.env, c.req.query("project"), await ownedProjectIds(c.env, creatorOf(c.get("user")))),
    ) satisfies SocialAccountsResponse,
  ),
);

// The TikTok account as TikTok reports it now, for the send dialog's TikTok settings.
accountRoutes.get("/social-accounts/:id/tiktok-creator", async (c) =>
  c.json({ creator: await tiktokCreatorOf(c.env, c.req.param("id")) } satisfies TikTokCreatorResponse),
);

// Move an account to another project.
accountRoutes.patch("/social-accounts/:id", requireAdminOrCreator, async (c) => {
  const b = await readJson(c);
  return c.json({
    account: socialAccountView(await moveSocialAccountToProject(c.env, c.req.param("id"), text(b.projectId, 80), actorOf(c.get("user")))),
  } satisfies SocialAccountResponse);
});

accountRoutes.get("/connect-links", requireAdmin, async (c) =>
  c.json({ links: (await listConnectLinks(c.env, c.req.query("project") || undefined)).map(connectLinkView) } satisfies ConnectLinkListResponse),
);

accountRoutes.post("/connect-links", requireAdmin, async (c) => {
  const b = await readJson(c);
  const created = await createProjectConnectLink(
    c.env,
    { project: text(b.projectId, 80), label: b.label, origin: new URL(c.req.url).origin },
    actorOf(c.get("user")),
  );
  return c.json({ link: connectLinkView(created.link), url: created.url } satisfies ConnectLinkCreated);
});

accountRoutes.delete("/connect-links/:id", requireAdmin, async (c) => {
  await revokeConnectLink(c.env, c.req.param("id"));
  return c.json({ ok: true } satisfies OkResponse);
});

accountRoutes.post("/social-accounts", requireAdmin, async (c) => {
  const b = await readJson(c);
  const account = await addSocialAccount(
    c.env,
    {
      projectId: text(b.projectId, 80),
      platform: b.platform,
      displayName: optionalString(b.displayName),
      platformAccountId: optionalString(b.platformAccountId),
      scope: optionalString(b.scope),
    },
    actorOf(c.get("user")),
  );
  return c.json({ account: socialAccountView(account) } satisfies SocialAccountResponse);
});

accountRoutes.post("/social-accounts/:id/tokens", requireAdmin, async (c) => {
  const b = await readJson(c);
  const account = await saveSocialTokens(
    c.env,
    c.req.param("id"),
    {
      accessToken: optionalString(b.accessToken),
      refreshToken: optionalString(b.refreshToken),
      expiresInSeconds: optionalNumber(b.expiresInSeconds),
      scope: optionalString(b.scope),
      displayName: optionalString(b.displayName),
      platformAccountId: optionalString(b.platformAccountId),
    },
    actorOf(c.get("user")),
  );
  return c.json({ account: socialAccountView(account) } satisfies SocialAccountResponse);
});

accountRoutes.delete("/social-accounts/:id", requireAdminOrCreator, async (c) => {
  await disconnectSocialAccount(c.env, c.req.param("id"), actorOf(c.get("user")));
  return c.json({ ok: true } satisfies OkResponse);
});
