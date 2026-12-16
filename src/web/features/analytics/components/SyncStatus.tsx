// When the numbers were last read, or that a read is running now.
import { when } from "../../../lib/format";

export interface SyncStatusProps {
  reading: boolean;
  lastSync: string | null;
}

export function SyncStatus({ reading, lastSync }: SyncStatusProps) {
  return (
    <span className={`an-sync small${reading ? " busy" : ""}`} aria-live="polite">
      <span className="an-dot" aria-hidden="true" />
      {reading ? "Reading latest numbers…" : lastSync ? `Updated ${when(lastSync)}` : "Not read yet"}
    </span>
  );
}
