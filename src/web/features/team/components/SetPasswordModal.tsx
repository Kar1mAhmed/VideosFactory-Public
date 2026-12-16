// An admin sets a creator's new password. The creator is signed out everywhere and signs in again with it.
import { useId, useState, type FormEvent } from "react";
import type { TeamUserView } from "../../../../../shared/contracts/team";
import { useAction } from "../../../lib/hooks";
import { Button, Field, Input, Modal } from "../../../ui";
import { setCreatorPassword } from "../api";

export interface SetPasswordModalProps {
  person: TeamUserView;
  onClose: () => void;
}

export function SetPasswordModal({ person, onClose }: SetPasswordModalProps) {
  const [password, setPassword] = useState("");
  const save = useAction(() => setCreatorPassword(person.id, password), { success: `New password set for ${person.name}`, onSuccess: onClose });
  const formId = useId();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void save.run();
  };
  return (
    <Modal
      title={`New password for ${person.name}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} pending={save.pending} pendingLabel="Saving…">
            Set password
          </Button>
        </>
      }
    >
      <form id={formId} className="form" onSubmit={submit}>
        <Field label="New password" help="At least 10 characters. They are signed out and sign in again with it.">
          <Input type="text" required autoFocus minLength={10} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}
