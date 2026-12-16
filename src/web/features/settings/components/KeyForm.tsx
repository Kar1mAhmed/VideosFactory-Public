// Add a key for a service, or rename or replace one. The value is typed into a password field and
// never shown again.
import { useId, useState, type FormEvent } from "react";
import type { KeyProvider, KeyProviderView, KeyView } from "../../../../../shared/contracts/settings";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Button, Checkbox, Field, Input, Modal } from "../../../ui";
import { KEYS_KEY, addKey, updateKey } from "../api";

export type KeyFormTarget = { mode: "add"; provider: KeyProvider } | { mode: "edit"; key: KeyView };

export interface KeyFormProps {
  target: KeyFormTarget;
  provider?: KeyProviderView;
  onClose: () => void;
}

export function KeyForm({ target, provider, onClose }: KeyFormProps) {
  const label = provider?.label ?? "";
  const key = target.mode === "edit" ? target.key : null;
  const [name, setName] = useState(key?.name ?? "");
  const [value, setValue] = useState("");
  const [notes, setNotes] = useState(key?.notes ?? "");
  const [isDefault, setIsDefault] = useState(false);

  const save = useAction(
    async () => {
      if (target.mode === "edit") await updateKey(target.key.id, { name, notes, ...(value ? { value } : {}) });
      else await addKey({ provider: target.provider, name, value, notes, isDefault });
    },
    {
      success: key ? "Key saved" : `${label} key added`,
      onSuccess: () => {
        void invalidate(KEYS_KEY);
        onClose();
      },
    },
  );
  const formId = useId();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void save.run();
  };

  return (
    <Modal
      title={key ? `Edit ${key.name}` : `Add ${label} key`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} pending={save.pending} pendingLabel="Saving…">
            {key ? "Save" : "Add key"}
          </Button>
        </>
      }
    >
      <form id={formId} className="form" onSubmit={submit}>
        <Field label="Name" help="Something people recognise: whose account it is, or what it is for.">
          <Input required autoFocus placeholder="e.g. Hommos account" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field
          label={key ? `New value (leave empty to keep ${key.hint})` : provider?.format ? "Value" : "API key"}
          help={`${provider?.format ? `Write it as ${provider.format}. ` : ""}Shown only once. Afterwards only its last four characters are visible.`}
        >
          <Input className="mono" type="password" autoComplete="off" required={!key} value={value} onChange={(e) => setValue(e.target.value.trim())} />
        </Field>
        <Field label="Notes" help="Optional: plan, limits, who to ask about it.">
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        {!key ? <Checkbox label="Make it the default for projects that have not chosen a key" checked={isDefault} onChange={setIsDefault} /> : null}
      </form>
    </Modal>
  );
}
