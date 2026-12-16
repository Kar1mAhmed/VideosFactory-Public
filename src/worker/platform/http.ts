// HTTP building blocks with no business rules: reading a JSON body, the caller's address,
// the health check and the error handler that turns an AppError into `{ error }`.
import type { Context, ErrorHandler } from "hono";
import { pingDatabase } from "./db";
import type { Env } from "./env";
import { AppError, fail } from "./errors";

/** The JSON body as an object (anything that is not an object reads as {}), or a 400 when it is not JSON. */
export const readJson = async (c: { req: { json: () => Promise<unknown> } }): Promise<Record<string, unknown>> => {
  try {
    const data = await c.req.json();
    return data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  } catch {
    throw fail(400, "The request body must be JSON.");
  }
};

/**
 * The address the caller used. Behind a proxy or tunnel that speaks plain http to the Worker
 * (local tests through a Cloudflare Tunnel), X-Forwarded-Proto says the outside was https; it is
 * only ever used to upgrade http to https, never the other way.
 */
export function publicOrigin(request: Request): string {
  const url = new URL(request.url);
  if (url.protocol === "http:" && request.headers.get("x-forwarded-proto") === "https") url.protocol = "https:";
  return url.origin;
}

export const errorHandler: ErrorHandler<{ Bindings: Env }> = (err, c) => {
  if (err instanceof AppError) return c.json({ error: err.message }, err.status as 400);
  console.error(err);
  return c.json({ error: "Something went wrong on the server. Try again." }, 500);
};

/** GET /api/health: can the Worker reach its database and its bucket. */
export async function healthCheck(c: Context<{ Bindings: Env }>): Promise<Response> {
  const d1 = await pingDatabase(c.env.DB).then(
    () => true,
    () => false,
  );
  const r2 = await c.env.ASSETS_BUCKET.list({ limit: 1 }).then(
    () => true,
    () => false,
  );
  return c.json({ ok: d1 && r2, d1, r2 });
}
