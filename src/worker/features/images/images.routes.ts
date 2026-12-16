// HTTP routes of images. The image library stores no files and has no dashboard page; what is left:
// Public: the signed link get_images gives to a library image's copy stored before the library kept links only.
// Signed in: storing an idea picture (the Ideas pages upload here, then attach the picture by its key).
import { Hono } from "hono";
import type { StoredImage } from "../../../../shared/contracts/images";
import type { AppEnv } from "../../platform/env";
import { checkLink } from "../settings";
import { serveStoredCopy, storeImage } from "./images.files";
import { getImageRow } from "./images.service";

export const publicRoutes = new Hono<AppEnv>();

publicRoutes.get("/dl/images/:id", async (c) => {
  const id = c.req.param("id");
  await checkLink(c.env, { purpose: "get", id: id, exp: c.req.query("exp"), sig: c.req.query("sig") });
  return serveStoredCopy(c.env, await getImageRow(c.env, id));
});

export const routes = new Hono<AppEnv>();

routes.post("/images/upload", async (c) =>
  c.json((await storeImage(c.env, await c.req.arrayBuffer(), c.req.header("content-type") ?? "")) satisfies StoredImage),
);
