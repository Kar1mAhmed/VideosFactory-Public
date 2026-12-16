// HTTP routes of footage. Footage jobs (Dark Dream stills and takes). All public: the signed links the Modal job
// uploads each file to and reports done or failed through.
import { Hono } from "hono";
import type { OkResponse } from "../../../../shared/contracts/common";
import type { FootageDoneResponse, FootageUploadResponse } from "../../../../shared/contracts/footage";
import type { AppEnv } from "../../platform/env";
import { readJson } from "../../platform/http";
import { text } from "../../platform/validate";
import { checkLink } from "../settings";
import { serveFootageFile } from "./footage.files";
import { failFootage, finishFootage, storeFootageFile } from "./footage.service";

export const publicRoutes = new Hono<AppEnv>();

// Footage jobs (Dark Dream): the Modal job uploads each still or clip, then says done or why it failed.
// One signature covers a job and a purpose, so a link names its file in the path.
publicRoutes.put("/dl/footage/:job/:file", async (c) => {
  const job = c.req.param("job");
  await checkLink(c.env, { purpose: "footage-put", id: job, exp: c.req.query("exp"), sig: c.req.query("sig") });
  return c.json({ ok: true, ...(await storeFootageFile(c.env, job, c.req.param("file"), c.req.raw)) } satisfies FootageUploadResponse);
});
publicRoutes.get("/dl/footage/:job/:file", async (c) => {
  const job = c.req.param("job");
  await checkLink(c.env, { purpose: "footage-get", id: job, exp: c.req.query("exp"), sig: c.req.query("sig") });
  return serveFootageFile(c.env, job, c.req.param("file"));
});
publicRoutes.post("/dl/footage/:job/done", async (c) => {
  const job = c.req.param("job");
  await checkLink(c.env, { purpose: "footage-done", id: job, exp: c.req.query("exp"), sig: c.req.query("sig") });
  const row = await finishFootage(c.env, job);
  return c.json({ ok: true, status: row.status } satisfies FootageDoneResponse);
});
publicRoutes.post("/dl/footage/:job/fail", async (c) => {
  const job = c.req.param("job");
  await checkLink(c.env, { purpose: "footage-fail", id: job, exp: c.req.query("exp"), sig: c.req.query("sig") });
  const b = await readJson(c);
  await failFootage(c.env, job, text(b.error, 1000) || "The footage job failed without a reason.");
  return c.json({ ok: true } satisfies OkResponse);
});
