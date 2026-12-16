// Every saved version of the style, newest first, with Restore on the older ones. Restoring saves
// that version again as the newest, so nothing is lost.
import { useState } from "react";
import type { StyleVersionEntry } from "../../../../../../shared/contracts/styles";
import { when } from "../../../../lib/format";
import { Button, Chip, List, ListRow, useConfirm } from "../../../../ui";

export interface HistorySectionProps {
  versions: StyleVersionEntry[];
  current: number;
  dirty: boolean;
  restoring: boolean;
  onRestore: (version: number) => void;
}

export function HistorySection({ versions, current, dirty, restoring, onRestore }: HistorySectionProps) {
  const confirm = useConfirm();
  const [picked, setPicked] = useState<number | null>(null);
  const restore = async (version: number) => {
    if (dirty && !(await confirm(`Restore version ${version}`, "You have unsaved changes. Restoring will discard them."))) return;
    setPicked(version);
    onRestore(version);
  };
  return (
    <List label="Saved versions">
      {versions.map((v) => (
        <ListRow
          key={v.version}
          start={<Chip tone={v.version === current ? "ink" : "soft"}>v{v.version}</Chip>}
          title={v.note || "No note"}
          sub={`${v.created_by_name || v.created_by_kind} · ${when(v.created_at)}`}
          end={
            v.version !== current ? (
              <Button
                variant="ghost"
                size="sm"
                pending={restoring && picked === v.version}
                disabled={restoring && picked !== v.version}
                onClick={() => void restore(v.version)}
              >
                Restore
              </Button>
            ) : (
              <span className="small muted">Current</span>
            )
          }
        />
      ))}
    </List>
  );
}
