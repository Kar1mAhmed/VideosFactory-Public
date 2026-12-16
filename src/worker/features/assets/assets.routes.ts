// HTTP routes of assets. Content-addressed image uploads (style example frames and references) and serving them.
import { Hono } from "hono";
import type { AssetUploadView } from "../../../../shared/contracts/assets";
import { type AppEnv, actorOf } from "../../platform/env";
import { text } from "../../platform/validate";
import { serveAsset } from "./assets.files";
import { storeAsset } from "./assets.service";

export const routes = new Hono<AppEnv>();

routes.post("/assets", async (c) => {
  const contentType = (c.req.header("content-type") ?? "").split(";")[0].trim().toLowerCase();
  return c.json(
    (await storeAsset(
      c.env,
      { contentType, bytes: () => c.req.arrayBuffer(), name: text(c.req.header("x-filename"), 200) },
      actorOf(c.get("user")),
    )) satisfies AssetUploadView,
  );
});

routes.get("/assets/:file", (c) => serveAsset(c.env, c.req.param("file")));
