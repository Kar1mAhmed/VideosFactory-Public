// The words Claude reads in the catalogue: name, kind, summary, use when, not for. The code itself is
// changed by Claude, as a new version.
import { useId, useState, type FormEvent } from "react";
import type { ComponentPatchInput, ComponentView } from "../../../../../shared/contracts/components";
import { useAction } from "../../../lib/hooks";
import { Button, Field, Input, Modal, Select, Textarea } from "../../../ui";
import { KIND_OPTIONS } from "../labels";

export interface EditComponentDialogProps {
  component: ComponentView;
  onClose: () => void;
  /** Saves the change; resolves true when it was saved. */
  onSave: (patch: ComponentPatchInput) => Promise<boolean>;
}

export function EditComponentDialog({ component: c, onClose, onSave }: EditComponentDialogProps) {
  const formId = useId();
  const [f, setF] = useState({ name: c.name, kind: c.kind, summary: c.summary, useWhen: c.useWhen, avoidWhen: c.avoidWhen });
  const set = (patch: Partial<typeof f>) => setF((cur) => ({ ...cur, ...patch }));
  const save = useAction(async () => {
    if (await onSave(f)) onClose();
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void save.run();
  };
  return (
    <Modal
      title="Edit details"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} pending={save.pending} pendingLabel="Saving…">
            Save details
          </Button>
        </>
      }
    >
      <form id={formId} className="form" onSubmit={submit}>
        <p className="small muted">
          Claude decides from these lines whether to open the piece, so say what it can do. To change the code or who may use it, ask Claude.
        </p>
        <Field label="Name">
          <Input required maxLength={80} value={f.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Kind">
          <Select value={f.kind} onChange={(e) => set({ kind: e.target.value })} options={KIND_OPTIONS} />
        </Field>
        <Field label="Summary" help="One or two sentences: what it is and what it can do.">
          <Textarea rows={3} required maxLength={500} value={f.summary} onChange={(e) => set({ summary: e.target.value })} />
        </Field>
        <Field label="Use when" help="The shots or needs it fits.">
          <Textarea rows={2} maxLength={400} value={f.useWhen} onChange={(e) => set({ useWhen: e.target.value })} />
        </Field>
        <Field label="Not for" help="What it cannot do, or where building new is better.">
          <Textarea rows={2} maxLength={400} value={f.avoidWhen} onChange={(e) => set({ avoidWhen: e.target.value })} />
        </Field>
      </form>
    </Modal>
  );
}
