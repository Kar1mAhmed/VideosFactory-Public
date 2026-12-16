// The /api router, assembled from each feature's routes. Order matters and mirrors the gates:
// every request passes sameOrigin; the public routes (sign-in, signed /dl links, OAuth callbacks)
// come next; then requireUser, so everything mounted after it needs a session (an unknown path
// is 401 signed out, 404 signed in); then creatorGate, which limits a creator to their own work
// (features/creators). Within each group, routes whose patterns overlap keep their
// relative order because they live in the same feature file.
import { Hono } from "hono";
import * as activity from "./features/activity/activity.routes";
import * as analytics from "./features/analytics/analytics.routes";
import * as assets from "./features/assets/assets.routes";
import { requireUser, sameOrigin } from "./features/auth";
import * as auth from "./features/auth/auth.routes";
import * as brief from "./features/brief/brief.routes";
import * as channelAccounts from "./features/channel-accounts/channel-accounts.routes";
import * as community from "./features/community/community.routes";
import * as components from "./features/components/components.routes";
import { creatorGate } from "./features/creators";
import * as expenses from "./features/expenses/expenses.routes";
import * as footage from "./features/footage/footage.routes";
import * as ideas from "./features/ideas/ideas.routes";
import * as images from "./features/images/images.routes";
import * as media from "./features/media/media.routes";
import * as projects from "./features/projects/projects.routes";
import * as publishing from "./features/publishing/publishing.routes";
import * as scripts from "./features/scripts/scripts.routes";
import * as settings from "./features/settings/settings.routes";
import * as skills from "./features/skills/skills.routes";
import * as audioFolder from "./features/sounds/audio-folder.routes";
import * as sounds from "./features/sounds/sounds.routes";
import * as sources from "./features/sources/sources.routes";
import * as styles from "./features/styles/styles.routes";
import * as tasks from "./features/tasks/tasks.routes";
import * as team from "./features/team/team.routes";
import * as voice from "./features/voice/voice.routes";
import type { AppEnv } from "./platform/env";

export const api = new Hono<AppEnv>();

api.use("*", sameOrigin);

for (const router of [
  auth.publicRoutes,
  sounds.publicRoutes,
  audioFolder.publicRoutes,
  images.publicRoutes,
  ideas.publicRoutes,
  projects.publicRoutes,
  media.publicRoutes,
  voice.publicRoutes,
  footage.publicRoutes,
  sources.publicRoutes,
  styles.publicRoutes,
  components.publicRoutes,
  publishing.publicRoutes,
])
  api.route("/", router);

api.use("*", requireUser);
api.use("*", creatorGate);

for (const router of [
  auth.routes,
  team.routes,
  projects.routes,
  brief.routes,
  styles.routes,
  assets.routes,
  sounds.routes,
  audioFolder.routes,
  ideas.routes,
  images.routes,
  voice.routes,
  settings.routes,
  media.routes,
  publishing.routes,
  scripts.routes,
  sources.routes,
  components.routes,
  skills.routes,
  analytics.routes,
  activity.routes,
  community.routes,
  expenses.routes,
  tasks.routes,
  channelAccounts.routes,
])
  api.route("/", router);
