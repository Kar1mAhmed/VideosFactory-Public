// HTTP routes of skills. Global skills: list, create, read a version, save, remove.
import { Hono } from "hono";
import type { OkResponse } from "../../../../shared/contracts/common";
import type { SkillListResponse, SkillResponse } from "../../../../shared/contracts/skills";
import { type AppEnv, actorOf } from "../../platform/env";
import { readJson } from "../../platform/http";
import { optionalBoolean, optionalNumber, optionalString, text } from "../../platform/validate";
import { addSkill, archiveSkill, listSkills, loadSkill, saveSkill } from "./skills.service";
import { skillListItem, skillView } from "./skills.view";

export const routes = new Hono<AppEnv>();

routes.get("/skills", async (c) => c.json({ skills: (await listSkills(c.env)).map((s) => skillListItem(s)) } satisfies SkillListResponse));

routes.post("/skills", async (c) => {
  const b = await readJson(c);
  const loaded = await addSkill(
    c.env,
    { name: text(b.name, 80), description: text(b.description, 300), body: optionalString(b.body) ?? "" },
    actorOf(c.get("user")),
  );
  return c.json({ skill: skillView(loaded) } satisfies SkillResponse);
});

routes.get("/skills/:id", async (c) => {
  const v = c.req.query("version");
  return c.json({ skill: skillView(await loadSkill(c.env, c.req.param("id"), v ? Number(v) : undefined)) } satisfies SkillResponse);
});

routes.put("/skills/:id", async (c) => {
  const b = await readJson(c);
  const loaded = await saveSkill(
    c.env,
    c.req.param("id"),
    {
      name: optionalString(b.name),
      description: optionalString(b.description),
      body: optionalString(b.body),
      isEnabled: optionalBoolean(b.isEnabled),
      note: text(b.note, 300),
      baseVersion: optionalNumber(b.baseVersion),
    },
    actorOf(c.get("user")),
  );
  return c.json({ skill: skillView(loaded) } satisfies SkillResponse);
});

routes.delete("/skills/:id", async (c) => {
  await archiveSkill(c.env, c.req.param("id"), actorOf(c.get("user")));
  return c.json({ ok: true } satisfies OkResponse);
});
