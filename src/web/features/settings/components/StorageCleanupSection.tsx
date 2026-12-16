// Settings, Configuration, admins only: the storage cleanup. A daily job deletes the R2 file of a
// video once it is posted and confirmed live on every platform of its project and the wait is over.
// It starts in dry-run mode; "Run now (dry run)" shows what it would delete, and an admin switches
// to "delete" only after reading that list. Deleting from R2 cannot be undone.
import { useState } from "react";
import {
  CLEANUP_KEEP_LABEL,
  CLEANUP_MODES,
  MAX_CLEANUP_WAIT_DAYS,
  type CleanupMode,
  type StorageCleanupView,
} from "../../../../../shared/contracts/storage-cleanup";
import { fileSize, plural, when } from "../../../lib/format";
import { useAction } from "../../../lib/hooks";
import { invalidate, useQuery } from "../../../lib/query";
import { Button, Chip, Field, Input, List, ListRow, QueryState, Select, SkeletonRows, useConfirm } from "../../../ui";
import { STORAGE_CLEANUP_KEY, getStorageCleanup, runStorageCleanupDryRun, saveStorageCleanup } from "../api";

const MODE_LABEL: Record<CleanupMode, string> = { "dry-run": "Dry run (only list, delete nothing)", delete: "Delete (removes files from R2 for good)" };

function Settings({ data }: { data: StorageCleanupView }) {
  const confirm = useConfirm();
  const [mode, setMode] = useState<CleanupMode>(data.mode);
  const [waitDays, setWaitDays] = useState(String(data.waitDays));
  const dirty = mode !== data.mode || waitDays !== String(data.waitDays);
  const save = useAction(() => saveStorageCleanup({ mode, waitDays: Number(waitDays) }), {
    success: "Saved",
    onSuccess: () => void invalidate(STORAGE_CLEANUP_KEY),
  });
  const dryRun = useAction(runStorageCleanupDryRun, {
    success: (r) => `${plural(r.lastRun?.candidateCount ?? 0, "file")} would be deleted. Nothing was deleted.`,
    onSuccess: () => void invalidate(STORAGE_CLEANUP_KEY),
  });
  const submit = async () => {
    if (mode === "delete" && data.mode !== "delete") {
      const ok = await confirm(
        "Switch to real deletion",
        `From the next run (daily at 04:15 UTC), up to ${data.maxPerRun} videos a day lose their file in R2 for good once they are posted on every platform and ${waitDays} days old. The video, its links and its script stay. This cannot be undone. Have you read the dry-run list?`,
        true,
      );
      if (!ok) return;
    }
    void save.run();
  };

  return (
    <div className="stack">
      <div className="row">
        <Field label="Mode">
          <Select
            value={mode}
            onChange={(e) => setMode(e.target.value as CleanupMode)}
            options={CLEANUP_MODES.map((m) => ({ value: m, label: MODE_LABEL[m] }))}
          />
        </Field>
        <Field label="Wait after the last post (days)">
          <Input type="number" min={0} max={MAX_CLEANUP_WAIT_DAYS} value={waitDays} onChange={(e) => setWaitDays(e.target.value)} />
        </Field>
        <Button disabled={!dirty} pending={save.pending} pendingLabel="Saving…" onClick={() => void submit()}>
          Save
        </Button>
        <Button variant="ghost" pending={dryRun.pending} pendingLabel="Checking…" onClick={() => void dryRun.run()}>
          Run now (dry run)
        </Button>
      </div>
      <LastRun run={data.lastRun} />
    </div>
  );
}

function LastRun({ run }: { run: StorageCleanupView["lastRun"] }) {
  if (!run) return <p className="small muted">It has not run yet. It runs daily; press Run now (dry run) to see what it would delete.</p>;
  const kept = Object.entries(run.keptByReason) as [keyof typeof CLEANUP_KEEP_LABEL, number][];
  return (
    <div className="stack">
      <p className="small" role="status">
        Last run {when(run.at)} ({run.dryRun ? "dry run" : "delete"}, {run.trigger}): <strong>{plural(run.candidateCount, "video")}</strong>{" "}
        {run.dryRun ? "would be deleted" : "deleted"} ({fileSize(run.bytes)}) of {plural(run.checked, "published video")} with a file.
        {run.deferred ? ` ${run.deferred} wait for the next run.` : ""}
        {run.errors.length ? ` ${plural(run.errors.length, "problem")}: ${run.errors.join("; ")}` : ""}
      </p>
      {run.candidates.length ? (
        <List label={run.dryRun ? "Would be deleted" : "Deleted"}>
          {run.candidates.map((c) => (
            <ListRow
              key={c.videoId}
              title={c.title}
              sub={`Live on ${c.platforms.join(", ")}; last post ${c.lastPostedAt.slice(0, 10)}`}
              end={<Chip tone={c.deletedAt ? "ok" : "warn"}>{c.deletedAt ? `Deleted · ${fileSize(c.bytes)}` : `Would delete · ${fileSize(c.bytes)}`}</Chip>}
            />
          ))}
        </List>
      ) : null}
      {kept.length ? <p className="small muted">Kept: {kept.map(([reason, n]) => `${CLEANUP_KEEP_LABEL[reason].toLowerCase()} (${n})`).join(", ")}.</p> : null}
    </div>
  );
}

export function StorageCleanupSection() {
  const query = useQuery(STORAGE_CLEANUP_KEY, getStorageCleanup);
  return (
    <section className="settings-section" aria-labelledby="storage-cleanup-title">
      <div className="settings-section-head">
        <div>
          <h2 className="h2" id="storage-cleanup-title">
            Storage cleanup
          </h2>
          <p className="small muted">
            Deletes a video's file from R2 once it is posted and confirmed live on every platform of its project and the wait is over. The video, its published
            links and its script stay; only the file, poster and preview copy go. Runs daily.
          </p>
        </div>
      </div>
      <QueryState query={query} skeleton={<SkeletonRows rows={2} />}>
        {(data) => <Settings key={`${data.mode}-${data.waitDays}`} data={data} />}
      </QueryState>
    </section>
  );
}
