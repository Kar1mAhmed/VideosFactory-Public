// A skill's saved versions, newest first. Restore loads an old text into the editor; nothing is
// saved until the person saves.
import type { SkillView } from "../../../../../shared/contracts/skills";
import { List, Modal } from "../../../ui";
import { SkillVersionRow } from "./SkillVersionRow";

export interface SkillHistoryModalProps {
  skill: SkillView;
  onClose: () => void;
  onRestore: (version: number, body: string) => void;
}

export function SkillHistoryModal({ skill, onClose, onRestore }: SkillHistoryModalProps) {
  return (
    <Modal title="History" onClose={onClose}>
      <p className="muted">Restoring loads an old version into the editor. Nothing changes until you save.</p>
      <List label="Versions">
        {skill.versions.map((v) => (
          <SkillVersionRow key={v.version} skillId={skill.id} entry={v} current={v.version === skill.currentVersion} onRestore={onRestore} />
        ))}
      </List>
    </Modal>
  );
}
