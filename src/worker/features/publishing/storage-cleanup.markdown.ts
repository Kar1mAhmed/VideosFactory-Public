// The storage cleanup's run as text for Claude (the preview_storage_cleanup tool).
import { CLEANUP_KEEP_LABEL, type CleanupRunView } from "../../../../shared/contracts/storage-cleanup";
import { sizeInBytes } from "../../platform/format";

export function cleanupRunMarkdown(run: CleanupRunView, settings: { mode: string; waitDays: number }): string {
  const kept = Object.entries(run.keptByReason) as [keyof typeof CLEANUP_KEEP_LABEL, number][];
  return [
    `# Storage cleanup, dry run`,
    `Saved mode: **${settings.mode}** (a real run deletes only in mode "delete", set by an admin in Settings, Configuration). Wait after the last post: ${settings.waitDays} days. Nothing was deleted by this run.`,
    `${run.checked} published videos still have a file. **${run.candidateCount}** would be deleted (${sizeInBytes(run.bytes)}).`,
    run.candidates.length
      ? run.candidates
          .map((c) => `- \`${c.videoId}\` ${c.title}: ${sizeInBytes(c.bytes)}, live on ${c.platforms.join(", ")}, last post ${c.lastPostedAt.slice(0, 10)}`)
          .join("\n")
      : "No video qualifies yet.",
    kept.length ? `## Kept\n\n${kept.map(([reason, n]) => `- ${CLEANUP_KEEP_LABEL[reason]}: ${n}`).join("\n")}` : "",
    run.kept.length ? run.kept.map((k) => `- \`${k.videoId}\` ${k.title}: ${k.detail}`).join("\n") : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}
