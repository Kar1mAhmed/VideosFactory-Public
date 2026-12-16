// One saved version of a skill in its history, with Restore.
import type { SkillVersionEntry } from "../../../../../shared/contracts/skills";
import { when } from "../../../lib/format";
import { useAction } from "../../../lib/hooks";
import { Button, Chip, ListRow } from "../../../ui";
import { getSkill } from "../api";

export interface SkillVersionRowProps {
  skillId: string;
  entry: SkillVersionEntry;
  current: boolean;
  onRestore: (version: number, body: string) => void;
}

export function SkillVersionRow({ skillId, entry, current, onRestore }: SkillVersionRowProps) {
  const restore = useAction(() => getSkill(skillId, entry.version), { onSuccess: (r) => onRestore(entry.version, r.skill.body) });
  return (
    <ListRow
      start={<Chip tone={current ? "ink" : "soft"}>v{entry.version}</Chip>}
      title={entry.note || "No note"}
      sub={`${entry.created_by_name || entry.created_by_kind} · ${when(entry.created_at)}`}
      end={
        current ? (
          <span className="small muted">Current</span>
        ) : (
          <Button variant="ghost" size="sm" pending={restore.pending} onClick={() => void restore.run()}>
            Restore
          </Button>
        )
      }
    />
  );
}
