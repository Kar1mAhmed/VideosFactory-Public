// Add a creator: name, email and the password the admin chooses. The creator signs in with them on
// the usual sign-in page and sees only their own projects, styles, videos and publications.
import { useId, useState, type FormEvent } from "react";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Button, Field, Input, Modal } from "../../../ui";
import { TEAM_KEY, addCreator } from "../api";

export interface AddCreatorModalProps {
  onClose: () => void;
}

export function AddCreatorModal({ onClose }: AddCreatorModalProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const add = useAction(() => addCreator({ name, email, password }), {
    success: () => `${name} can sign in with ${email} and that password`,
    onSuccess: () => {
      void invalidate(TEAM_KEY);
      onClose();
    },
  });
  const formId = useId();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void add.run();
  };
  return (
    <Modal
      title="Add a creator"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} pending={add.pending} pendingLabel="Adding…">
            Add creator
          </Button>
        </>
      }
    >
      <form id={formId} className="form" onSubmit={submit}>
        <p className="muted">
          A creator sees only the projects, styles, videos and posts they make, and can use the team's sounds and images. Send them the email and password
          yourself.
        </p>
        <Field label="Name">
          <Input required autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Email">
          <Input type="email" required autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password" help="At least 10 characters.">
          <Input type="text" required minLength={10} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}
