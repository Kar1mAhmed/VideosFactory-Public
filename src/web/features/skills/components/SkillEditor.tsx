// The skill's page body: name, on/off (takes effect at once), what it covers, the text, Save with an
// optional note, History, and Remove at the end.
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import type { SkillView } from "../../../../../shared/contracts/skills";
import { wordsIn } from "../../../lib/format";
import { changedFields, useAction, useServerDraft } from "../../../lib/hooks";
import { invalidate, setQueryData } from "../../../lib/query";
import { Button, Field, Input, MarkdownField, NewerVersionNotice, PageHead, Switch, useConfirm } from "../../../ui";
import { SKILLS_KEY, removeSkill, saveSkill, skillKey } from "../api";
import { useSkillSwitch } from "../hooks";
import { SkillHistoryModal } from "./SkillHistoryModal";

export interface SkillEditorProps {
  skill: SkillView;
  back: { to: string; label: string };
}

type SkillText = Pick<SkillView, "name" | "description" | "body">;
const textOf = (s: SkillView): SkillText => ({ name: s.name, description: s.description, body: s.body });

export function SkillEditor({ skill, back }: SkillEditorProps) {
  const nav = useNavigate();
  const confirm = useConfirm();
  // A version saved elsewhere (Claude's save_skill, another tab) replaces the text only while nothing
  // is unsaved here; otherwise the edits stay, a notice says so, and Save is refused by the server
  // (it sends the version the edits started from) until the newer version is loaded.
  const form = useServerDraft(textOf(skill), skill.currentVersion);
  const { name, description, body } = form.draft;
  const set = (patch: Partial<SkillText>) => form.setDraft((cur) => ({ ...cur, ...patch }));
  const [note, setNote] = useState("");
  const [history, setHistory] = useState(false);
  const toggle = useSkillSwitch(skill);
  const dirty = form.dirty;

  const save = useAction(() => saveSkill(skill.id, { ...changedFields(form.base, form.draft), note, baseVersion: form.baseVersion }), {
    success: (r) => `Saved (version ${r.skill.currentVersion})`,
    onSuccess: (r) => {
      setNote("");
      form.saved(textOf(r.skill), r.skill.currentVersion);
      setQueryData(skillKey(skill.id), r);
      void invalidate(SKILLS_KEY);
    },
  });
  const remove = useAction(() => removeSkill(skill.id), {
    success: "Skill removed",
    onSuccess: () => {
      void invalidate(SKILLS_KEY);
      nav("/skills");
    },
  });
  const askRemove = async () => {
    if (await confirm("Remove skill", `Claude will stop reading "${skill.name}". To pause it instead, switch it off.`, true)) void remove.run();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (dirty) void save.run();
  };

  return (
    <>
      <PageHead title={skill.name} lead={`Version ${form.baseVersion} · ${wordsIn(body)}`} back={back}>
        <Button variant="ghost" size="sm" onClick={() => setHistory(true)}>
          History
        </Button>
      </PageHead>
      <form className="form" onSubmit={submit}>
        {form.newer ? (
          <NewerVersionNotice
            message={`Version ${form.latestVersion} was saved meanwhile. Your edits are kept, but a save that changes the text is refused until you load it.`}
            onLoad={form.discard}
          />
        ) : null}
        <div className="form-grid">
          <Field label="Name">
            <Input value={name} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <div className="field">
            <span className="label">Used by Claude</span>
            <Switch
              className="skill-editor-switch"
              label={skill.isEnabled ? "On: read before every video" : "Off: kept but not read"}
              checked={skill.isEnabled}
              onChange={(on) => void toggle.run(on)}
            />
          </div>
          <Field label="What it covers" className="wide">
            <Input value={description} onChange={(e) => set({ description: e.target.value })} />
          </Field>
        </div>
        <MarkdownField
          label="Skill content"
          minHeight={520}
          value={body}
          onChange={(text) => set({ body: text })}
          empty="This skill has no content yet. Switch to Edit to write it."
        />
        <div className="row">
          <Input
            className="skill-editor-note"
            aria-label="What changed"
            placeholder="What changed? (optional)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <Button type="submit" disabled={!dirty} pending={save.pending} pendingLabel="Saving…">
            {dirty ? "Save" : "Saved"}
          </Button>
        </div>
      </form>

      <div className="quiet-zone">
        <div>
          <strong>Remove this skill</strong>
          <p className="small muted">Claude stops reading it. To pause it instead, switch it off above.</p>
        </div>
        <Button variant="danger" size="sm" pending={remove.pending} onClick={() => void askRemove()}>
          Remove skill
        </Button>
      </div>

      {history ? (
        <SkillHistoryModal
          skill={skill}
          onClose={() => setHistory(false)}
          onRestore={(version, text) => {
            set({ body: text });
            setNote(`Restored version ${version}`);
            setHistory(false);
          }}
        />
      ) : null}
    </>
  );
}
