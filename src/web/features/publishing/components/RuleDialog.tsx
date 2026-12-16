// An admin edits a rule in force: its level, numbers, message and source, switches it on or off,
// or records that the source still says the same. Only the fields that changed are sent; when the
// gate's rules change, the server checks every video in review again.
import { useId, useState, type FormEvent } from "react";
import type { PlatformRuleView } from "../../../../../shared/contracts/publishing";
import { RULE_LEVELS, type RuleLevel } from "../../../../../shared/domain/platform-rules";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Button, Checkbox, Field, Input, Modal, Select, Switch, Textarea } from "../../../ui";
import { PLATFORM_RULES_KEY, editPlatformRule } from "../api";
import { RULE_LEVEL_LABEL, RULE_PLATFORM_LABEL } from "../labels";
import { type Draft, draftOf, ruleEdit } from "../rule-list";

export interface RuleDialogProps {
  rule: PlatformRuleView;
  onClose: () => void;
}

export function RuleDialog({ rule, onClose }: RuleDialogProps) {
  const [draft, setDraft] = useState(() => draftOf(rule));
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const edit = ruleEdit(rule, draft);
  const badNumber = Object.values(draft.params).some((v) => v.trim() === "" || !Number.isFinite(Number(v)));
  const save = useAction(() => editPlatformRule(rule.uid, edit), {
    success: (r) => (r.rechecked ? `Rule saved. ${r.rechecked} video${r.rechecked === 1 ? "" : "s"} in review checked again.` : "Rule saved"),
    onSuccess: () => {
      void invalidate(PLATFORM_RULES_KEY);
      onClose();
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (Object.keys(edit).length && !badNumber) void save.run();
  };
  const formId = useId();
  const proposal = rule.status === "proposed";
  return (
    <Modal
      title={`${rule.id}: ${rule.title || "Rule"}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={save.pending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} pending={save.pending} disabled={!Object.keys(edit).length || badNumber}>
            Save
          </Button>
        </>
      }
    >
      <form id={formId} className="stack" onSubmit={submit}>
        <p className="small muted">
          {RULE_PLATFORM_LABEL[rule.platform]} · {rule.kind}. The check itself is code; here you set how strict it is, its numbers and what the reviewer reads.
        </p>
        {proposal ? null : <Switch label="Rule on" checked={draft.on} onChange={(on) => set({ on })} />}
        <Field label="Level" help="Blocks: the platform is skipped for the video. Warns: a reviewer must accept it. Info: context only.">
          <Select
            value={draft.level}
            onChange={(e) => set({ level: e.target.value as RuleLevel })}
            options={RULE_LEVELS.map((l) => ({ value: l, label: RULE_LEVEL_LABEL[l] }))}
          />
        </Field>
        <Field label="Name">
          <Input value={draft.title} maxLength={80} onChange={(e) => set({ title: e.target.value })} />
        </Field>
        {Object.keys(draft.params).map((name) => (
          <Field key={name} label={name} error={draft.params[name].trim() === "" || !Number.isFinite(Number(draft.params[name])) ? "A number." : null}>
            <Input inputMode="decimal" value={draft.params[name]} onChange={(e) => set({ params: { ...draft.params, [name]: e.target.value } })} />
          </Field>
        ))}
        <Field label="Message" help="What the reviewer reads. {name} is filled with a number above or a measured value.">
          <Textarea rows={4} value={draft.message} maxLength={600} onChange={(e) => set({ message: e.target.value })} />
        </Field>
        <Field label="Source" help="The official page the rule comes from.">
          <Input type="url" value={draft.sourceUrl} onChange={(e) => set({ sourceUrl: e.target.value })} />
        </Field>
        <Field label="Quote" help="The exact sentence on the source page, short. The weekly watcher looks for it.">
          <Textarea rows={2} value={draft.sourceQuote} maxLength={400} onChange={(e) => set({ sourceQuote: e.target.value })} />
        </Field>
        <Checkbox label="I checked the source today and it still says this" checked={draft.verified} onChange={(verified) => set({ verified })} />
      </form>
    </Modal>
  );
}
