// New skill: a name and one sentence on what it covers; the text is written on its page.
import { useId, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useAction } from "../../../lib/hooks";
import { invalidate, setQueryData } from "../../../lib/query";
import { Button, Field, Input, Modal, Textarea } from "../../../ui";
import { SKILLS_KEY, createSkill, skillKey } from "../api";

export interface NewSkillModalProps {
  onClose: () => void;
}

export function NewSkillModal({ onClose }: NewSkillModalProps) {
  const nav = useNavigate();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const create = useAction(() => createSkill({ name, description, body: "" }), {
    onSuccess: (r) => {
      setQueryData(skillKey(r.skill.id), r);
      void invalidate(SKILLS_KEY);
      nav(`/skills/${r.skill.id}`);
    },
  });
  const formId = useId();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void create.run();
  };
  return (
    <Modal
      title="New skill"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} pending={create.pending} pendingLabel="Creating…">
            Create skill
          </Button>
        </>
      }
    >
      <form id={formId} className="form" onSubmit={submit}>
        <Field label="Name">
          <Input required autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="What it covers" help="One sentence. Claude uses it to decide when to read the skill.">
          <Textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}
