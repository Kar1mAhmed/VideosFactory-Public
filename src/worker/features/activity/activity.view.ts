// What the activity feed sends out: each line as stored. The type is in shared/contracts/activity.ts.
import type { ActivityView } from "../../../../shared/contracts/activity";
import type { ActivityRow } from "./activity.service";

export const activityView = (r: ActivityRow): ActivityView => ({
  id: r.id,
  actor_kind: r.actor_kind,
  actor_name: r.actor_name,
  action: r.action,
  entity_type: r.entity_type,
  entity_id: r.entity_id,
  project_id: r.project_id,
  summary: r.summary,
  created_at: r.created_at,
});
