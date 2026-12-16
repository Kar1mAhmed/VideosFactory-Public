// Report a problem with a key (out of credits, blocked, refused), so sessions skip it and the
// team sees it. Claude sessions report the same with the report_key_problem tool.
import { useId, useState, type FormEvent } from "react";
import { KEY_FLAGS, type KeyFlag, type KeyView } from "../../../../../shared/contracts/settings";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Button, Field, Input, Modal, Select } from "../../../ui";
import { KEYS_KEY, flagKey } from "../api";
import { FLAG_LABEL } from "../labels";

export interface KeyFlagFormProps {
  apiKey: KeyView;
  onClose: () => void;
}

export function KeyFlagForm({ apiKey: k, onClose }: KeyFlagFormProps) {
  const [problem, setProblem] = useState<KeyFlag>("out_of_credits");
  const [note, setNote] = useState("");
  const save = useAction(() => flagKey(k.id, { problem, note }), {
    success: `${k.name} is flagged`,
    onSuccess: () => {
      void invalidate(KEYS_KEY);
      onClose();
    },
  });
  const formId = useId();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void save.run();
  };
  return (
    <Modal
      title={`Flag ${k.name}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} pending={save.pending} pendingLabel="Flagging…">
            Flag key
          </Button>
        </>
      }
    >
      <form id={formId} className="form" onSubmit={submit}>
        <Field label="Problem">
          <Select
            value={problem}
            onChange={(e) => setProblem(e.target.value as KeyFlag)}
            options={KEY_FLAGS.map((f) => ({ value: f, label: FLAG_LABEL[f] }))}
          />
        </Field>
        <Field label="Note" help="Optional: what ElevenLabs said, or what to do about it.">
          <Input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}
