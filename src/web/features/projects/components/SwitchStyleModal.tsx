// Moves a project onto a fresh copy of another library style, after a confirm in the action's words.
import { useState } from "react";
import type { ProjectView } from "../../../../../shared/contracts/projects";
import type { StyleListItem } from "../../../../../shared/contracts/styles";
import { useAction } from "../../../lib/hooks";
import { Modal, useConfirm } from "../../../ui";
import { StylePicker } from "../../styles";
import { setProjectStyle } from "../api";
import { storeProject } from "../hooks";

export interface SwitchStyleModalProps {
  project: ProjectView;
  pageKey: string;
  onClose: () => void;
}

export function SwitchStyleModal({ project, pageKey, onClose }: SwitchStyleModalProps) {
  const confirm = useConfirm();
  const [picked, setPicked] = useState<StyleListItem | null>(null);
  // The style travels with the result: `picked` is not yet set when the options are read.
  const change = useAction(async (s: StyleListItem) => ({ saved: await setProjectStyle(project.id, s.id), style: s }), {
    success: ({ style }) => `Now using ${style.name}`,
    onSuccess: ({ saved }) => {
      // Without a setup the page refetches, which brings the new style line.
      storeProject(pageKey, saved);
      onClose();
    },
    onError: () => setPicked(null),
  });
  const pick = async (s: StyleListItem) => {
    if (!(await confirm(`Switch to ${s.name}`, `${project.name} gets a fresh copy of ${s.name}. Edits made to its current style will no longer be used.`, false))) return;
    setPicked(s);
    void change.run(s);
  };
  return (
    <Modal title="Switch to another style" size="lg" onClose={onClose}>
      <p>The project gets a fresh copy of the style you pick. The current style and its history are kept in the archive, but the project stops using them.</p>
      <StylePicker label="Styles" value={picked?.id} disabled={change.pending} onPick={(s) => void pick(s)} />
    </Modal>
  );
}
