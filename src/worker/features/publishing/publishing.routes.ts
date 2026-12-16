// HTTP routes of publishing, assembled from one file per topic: posts and publications,
// platform checks and the rules registry, social accounts and connect links, channel health, and signing in to connect accounts.
// Public (before requireUser): the OAuth callbacks and the connect link's sign-in start.
import { Hono } from "hono";
import type { AppEnv } from "../../platform/env";
import { accountRoutes } from "./accounts.routes";
import { checkRoutes } from "./checks.routes";
import { healthRoutes } from "./health.routes";
import { oauthPublicRoutes, oauthRoutes } from "./oauth.routes";
import { platformRuleRoutes } from "./platform-rules.routes";
import { publicationRoutes } from "./publications.routes";
import { storageCleanupRoutes } from "./storage-cleanup.routes";

export const publicRoutes = oauthPublicRoutes;

export const routes = new Hono<AppEnv>();

for (const router of [publicationRoutes, checkRoutes, platformRuleRoutes, accountRoutes, healthRoutes, oauthRoutes, storageCleanupRoutes])
  routes.route("/", router);
