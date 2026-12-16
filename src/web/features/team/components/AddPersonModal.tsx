// Add a person: name, email and role; the answer is the invite link they use to choose a password.
import { useId, useState, type FormEvent } from "react";
import type { UserRole } from "../../../../../shared/contracts/auth";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Button, Field, Input, Modal, Select } from "../../../ui";
import { TEAM_KEY, addPerson } from "../api";
import type { InviteLink } from "./InviteLinkModal";

export interface AddPersonModalProps {
  onClose: () => void;
  onAdded: (link: InviteLink) => void;
}

const ROLES = [
  { value: "member", label: "Member" },
  { value: "admin", label: "Admin" },
];

export function AddPersonModal({ onClose, onAdded }: AddPersonModalProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<UserRole>("member");
  const add = useAction(() => addPerson({ name, email, role }), {
    onSuccess: (r) => {
      void invalidate(TEAM_KEY);
      onAdded({ name, url: r.inviteUrl });
    },
  });
  const formId = useId();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void add.run();
  };
  return (
    <Modal
      title="Add a person"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} pending={add.pending} pendingLabel="Adding…">
            Add and get invite link
          </Button>
        </>
      }
    >
      <form id={formId} className="form" onSubmit={submit}>
        <Field label="Name">
          <Input required autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Email">
          <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Role" help="Admins can add people and create Claude access tokens.">
          <Select options={ROLES} value={role} onChange={(e) => setRole(e.target.value === "admin" ? "admin" : "member")} />
        </Field>
      </form>
    </Modal>
  );
}
