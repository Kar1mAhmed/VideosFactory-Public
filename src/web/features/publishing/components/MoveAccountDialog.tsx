// "Move to another project": the channel then takes that project's videos.
import { useId, useState, type FormEvent } from "react";
import type { SocialAccountView } from "../../../../../shared/contracts/publishing";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Button, Field, Modal, Select } from "../../../ui";
import { ACCOUNTS_KEY, moveSocialAccount } from "../api";

export interface MoveAccountDialogProps {
  account: SocialAccountView;
  projects: { id: string; name: string }[];
  onClose: () => void;
}

export function MoveAccountDialog({ account, projects, onClose }: MoveAccountDialogProps) {
  const others = projects.filter((p) => p.id !== account.projectId);
  const [target, setTarget] = useState(others[0]?.id ?? "");
  const targetName = others.find((p) => p.id === target)?.name ?? "the other project";
  const move = useAction(() => moveSocialAccount(account.id, target), {
    success: `${account.displayName || "The channel"} moved to ${targetName}`,
    onSuccess: () => {
      void invalidate(ACCOUNTS_KEY);
      onClose();
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (target) void move.run();
  };
  const formId = useId();
  return (
    <Modal
      title={`Move ${account.displayName || "channel"}`}
      size="sm"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={move.pending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} pending={move.pending} disabled={!target}>
            Move channel
          </Button>
        </>
      }
    >
      <form id={formId} className="stack" onSubmit={submit}>
        <Field label="Move to" help={`Its videos will be published from ${targetName} from now on. Posts already made stay where they are.`}>
          <Select value={target} autoFocus onChange={(e) => setTarget(e.target.value)} options={others.map((p) => ({ value: p.id, label: p.name }))} />
        </Field>
      </form>
    </Modal>
  );
}
