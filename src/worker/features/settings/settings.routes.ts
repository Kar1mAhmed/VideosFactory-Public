// HTTP routes of settings. Configuration: API keys, the Claude connection (instructions and access tokens) and
// installing the starter library.
import { Hono } from "hono";
import type { OkResponse } from "../../../../shared/contracts/common";
import type {
  ClaudeConnectionView,
  CreatedTokenView,
  KeySavedView,
  KeysRefreshedView,
  KeysView,
  KeyTestView,
  SeedProgressView,
} from "../../../../shared/contracts/settings";
import { type AppEnv, actorOf, creatorOf } from "../../platform/env";
import { publicOrigin, readJson } from "../../platform/http";
import { text } from "../../platform/validate";
import { defaultClaudeInstructions, seedNext } from "../../seed";
import { requireAdmin, requireAdminOrCreator } from "../auth";
import { listKeysWithProjects } from "../projects";
import { clearFlag, flagKey, latestChecks, refreshAllCredits, refreshKeyCredit } from "./credits.service";
import { claudeConnection, createAccessToken, revokeAccessToken, saveClaudeInstructions, setAccessTokenOwner } from "./claude.service";
import { PROVIDERS, type Provider, envFallbackOf } from "./keys.rules";
import { archiveKey, createKey, testKey, updateKey } from "./keys.service";
import { keyView, providerView } from "./keys.view";
import { claudeConnectionView } from "./settings.view";

export const routes = new Hono<AppEnv>();

routes.get("/keys", async (c) => {
  const [keys, checks] = await Promise.all([listKeysWithProjects(c.env), latestChecks(c.env)]);
  return c.json({
    providers: (Object.keys(PROVIDERS) as Provider[]).map((id) => providerView(id, Boolean(envFallbackOf(c.env, id)))),
    keys: keys.map((k) => keyView(k.row, k.projects, checks.get(k.row.id) ?? null)),
  } satisfies KeysView);
});

/** The credit of one key, and of every ElevenLabs key, asked again now. Any signed-in person. */
const savedWithCredit = async (env: AppEnv["Bindings"], row: Parameters<typeof keyView>[0]): Promise<KeySavedView> => ({
  key: keyView(row, [], (await latestChecks(env)).get(row.id) ?? null),
});

routes.post("/keys/refresh", async (c) => {
  return c.json((await refreshAllCredits(c.env, "person")) satisfies KeysRefreshedView);
});

routes.post("/keys/:id/refresh", async (c) => {
  return c.json((await savedWithCredit(c.env, await refreshKeyCredit(c.env, c.req.param("id"), "person"))) satisfies KeySavedView);
});

/** A problem with a key (out of credits, blocked, refused), and clearing it. Any signed-in person. */
routes.post("/keys/:id/flag", async (c) => {
  const b = await readJson(c);
  const row = await flagKey(c.env, { id: c.req.param("id"), problem: b.problem, note: b.note }, actorOf(c.get("user")));
  return c.json((await savedWithCredit(c.env, row)) satisfies KeySavedView);
});

routes.delete("/keys/:id/flag", async (c) => {
  return c.json((await savedWithCredit(c.env, await clearFlag(c.env, c.req.param("id"), actorOf(c.get("user"))))) satisfies KeySavedView);
});

routes.post("/keys", requireAdmin, async (c) => {
  return c.json({ key: keyView(await createKey(c.env, await readJson(c), actorOf(c.get("user")))) } satisfies KeySavedView);
});

routes.patch("/keys/:id", requireAdmin, async (c) => {
  const changes = await readJson(c);
  return c.json({ key: keyView(await updateKey(c.env, { id: c.req.param("id"), changes }, actorOf(c.get("user")))) } satisfies KeySavedView);
});

routes.delete("/keys/:id", requireAdmin, async (c) => {
  await archiveKey(c.env, c.req.param("id"), actorOf(c.get("user")));
  return c.json({ ok: true } satisfies OkResponse);
});

routes.post("/keys/:id/test", requireAdmin, async (c) => {
  return c.json({ ok: true, message: await testKey(c.env, c.req.param("id")) } satisfies KeyTestView);
});

routes.get("/claude", async (c) =>
  c.json(
    claudeConnectionView(
      publicOrigin(c.req.raw),
      await claudeConnection(c.env, defaultClaudeInstructions(), creatorOf(c.get("user"))),
    ) satisfies ClaudeConnectionView,
  ),
);

routes.put("/claude/instructions", async (c) => {
  const b = await readJson(c);
  await saveClaudeInstructions(c.env, b.instructions, actorOf(c.get("user")));
  return c.json({ ok: true } satisfies OkResponse);
});

routes.post("/claude/tokens", requireAdminOrCreator, async (c) => {
  const b = await readJson(c);
  // The only time the full token is ever returned.
  return c.json((await createAccessToken(c.env, text(b.name, 60), actorOf(c.get("user")))) satisfies CreatedTokenView);
});

routes.patch("/claude/tokens/:id", requireAdmin, async (c) => {
  const b = await readJson(c);
  await setAccessTokenOwner(c.env, c.req.param("id"), typeof b.ownerId === "string" && b.ownerId ? b.ownerId : null);
  return c.json({ ok: true } satisfies OkResponse);
});

routes.delete("/claude/tokens/:id", requireAdminOrCreator, async (c) => {
  await revokeAccessToken(c.env, c.req.param("id"));
  return c.json({ ok: true } satisfies OkResponse);
});

// Installs the next missing starter style or skill.
routes.post("/admin/seed", requireAdmin, async (c) => {
  return c.json((await seedNext(c.env)) satisfies SeedProgressView);
});
