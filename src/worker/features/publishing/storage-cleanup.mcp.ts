// MCP tool of the storage cleanup: a dry run that lists the videos whose files the cleanup would
// delete from R2 and why the others stay. It deletes nothing, in any mode. Switching the cleanup to
// real deletion is done by an admin on the dashboard. Listed in mcp/registry.ts.
import { obj } from "../../mcp/schema";
import type { Tool } from "../../mcp/types";
import { fail } from "../../platform/errors";
import { cleanupRunMarkdown } from "./storage-cleanup.markdown";
import { previewStorageCleanup, storageCleanupView } from "./storage-cleanup.service";

export const storageCleanupTool: Tool = {
  name: "preview_storage_cleanup",
  description:
    "Dry run of the storage cleanup: lists the videos whose file would be deleted from R2 because the video is posted and confirmed live on every platform of its project and the wait after the last post is over, and why every other published video keeps its file. Deletes nothing, whatever the cleanup's mode. Use it to check the list before an admin switches the cleanup to delete.",
  inputSchema: obj({}),
  run: async (env, _a, actor) => {
    if (actor.creatorId) throw fail(403, "The storage cleanup covers every project. Ask a team member.");
    const run = await previewStorageCleanup(env, "tool");
    return cleanupRunMarkdown(run, await storageCleanupView(env));
  },
};
