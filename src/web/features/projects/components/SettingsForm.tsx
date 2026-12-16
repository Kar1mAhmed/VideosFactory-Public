// A project's details and production settings. Saving sends only the fields changed here, so a
// change made meanwhile elsewhere (the status menu, Claude) is not overwritten.
import type { FormEvent } from "react";
import { DEFAULT_YOUTUBE_CATEGORY, YOUTUBE_CATEGORIES } from "../../../../../shared/domain/captions";
import { VISUALS, VISUALS_HELP, VISUALS_LABEL, isVisuals, visualsOf } from "../../../../../shared/domain/visuals";
import type { ProjectSavedView, ProjectSettings, ProjectUpdateInput, ProjectView } from "../../../../../shared/contracts/projects";
import { changedFields, useAction, useServerDraft } from "../../../lib/hooks";
import { useIsCreator } from "../../auth";
import { Button, Checkbox, Field, Input, NewerVersionNotice, Select, TagsInput, Textarea } from "../../../ui";
import { updateProject } from "../api";
import { usePeople } from "../hooks";
import { LANGUAGES, STATUS_CHOICES, STATUS_LABEL, isProjectColor, isProjectStatus } from "../labels";
import { TileColorPicker } from "./TileColorPicker";

export interface SettingsFormProps {
  project: ProjectView;
  onSaved: (saved: ProjectSavedView) => void;
}

type Details = Required<Pick<ProjectUpdateInput, "name" | "description" | "language" | "status" | "color">> & { ownerId: string };

const detailsOf = (p: ProjectView): Details => ({ name: p.name, description: p.description, language: p.language, status: p.status, color: isProjectColor(p.color) ? p.color : "lilac", ownerId: p.ownerId ?? "" });

interface Draft {
  details: Details;
  settings: ProjectSettings;
}

const draftOf = (p: ProjectView): Draft => ({ details: detailsOf(p), settings: p.settings });

/** What differs from where the form started. */
function changes(base: Draft, draft: Draft): ProjectUpdateInput {
  const out: ProjectUpdateInput = { ...changedFields(base.details, draft.details) };
  const settings = changedFields(base.settings, draft.settings);
  if (Object.keys(settings).length) out.settings = settings;
  return out;
}

export function SettingsForm({ project, onSaved }: SettingsFormProps) {
  const people = usePeople();
  const creator = useIsCreator();
  // The project changed elsewhere (a restore, the status menu, Claude): shown at once unless the
  // person has unsaved edits here; then only the fields changed here are sent.
  const form = useServerDraft(draftOf(project), project.updatedAt);
  const f = form.draft.details;
  const s = form.draft.settings;
  const setF = (details: Details) => form.setDraft((cur) => ({ ...cur, details }));
  const setS = (settings: ProjectSettings) => form.setDraft((cur) => ({ ...cur, settings }));
  const patch = changes(form.base, form.draft);
  const dirty = Object.keys(patch).length > 0;
  const save = useAction(() => updateProject(project.id, patch), {
    success: "Settings saved",
    onSuccess: (saved) => {
      form.saved(draftOf(saved.project), saved.project.updatedAt);
      onSaved(saved);
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (dirty) void save.run();
  };
  const owners = (people.data?.users ?? []).filter((u) => u.is_active || u.id === f.ownerId);

  return (
    <form className="form" onSubmit={submit}>
      {form.newer ? <NewerVersionNotice message="The project was changed meanwhile. Your edits are kept; saving sends only the fields you changed." onLoad={form.discard} /> : null}
      <div className="form-grid">
        <Field label="Name">
          <Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Status" help="Only active projects are produced on a schedule.">
          <Select value={f.status} onChange={(e) => isProjectStatus(e.target.value) && setF({ ...f, status: e.target.value })} options={STATUS_CHOICES.map((v) => ({ value: v, label: STATUS_LABEL[v] }))} />
        </Field>
        {creator ? null : (
          <Field label="Owner" help="The person responsible for this channel.">
            <Select value={f.ownerId} onChange={(e) => setF({ ...f, ownerId: e.target.value })} options={[{ value: "", label: "Unassigned" }, ...owners.map((u) => ({ value: u.id, label: u.name }))]} />
          </Field>
        )}
        <Field label="Video language">
          <Select value={f.language} onChange={(e) => setF({ ...f, language: e.target.value })} options={LANGUAGES} />
        </Field>
        <div className="field">
          <span className="label">Tile colour</span>
          <TileColorPicker value={f.color} onChange={(color) => setF({ ...f, color })} />
        </div>
        <Field label="What the channel is about" className="wide">
          <Textarea className="projects-short-text" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </Field>
        <Field label="Video length" help="Target, in seconds.">
          <Input type="number" min={5} max={600} value={s.videoLengthSec} onChange={(e) => setS({ ...s, videoLengthSec: Number(e.target.value) })} />
        </Field>
        <Field label="Videos per day">
          <Input type="number" min={0} max={20} value={s.postsPerDay} onChange={(e) => setS({ ...s, postsPerDay: Number(e.target.value) })} />
        </Field>
        <Field label="YouTube category" help="Sent with every YouTube upload. The video's language is the project's language.">
          <Select value={s.youtubeCategory ?? DEFAULT_YOUTUBE_CATEGORY} onChange={(e) => setS({ ...s, youtubeCategory: e.target.value })} options={YOUTUBE_CATEGORIES.map((c) => ({ value: c.id, label: c.label }))} />
        </Field>
        <div className="field wide">
          <Checkbox label="Wait for approval before videos" checked={s.requireScriptApproval} onChange={(on) => setS({ ...s, requireScriptApproval: on })} />
          <span className="help">
            {s.requireScriptApproval
              ? "On: scripts Claude writes wait on the Scripts tab until you approve them. Only approved scripts become videos."
              : "Off: scripts Claude writes arrive approved and ready to build. You can still comment on or reject one on the Scripts tab."}
          </span>
        </div>
        <Field label="Visuals" className="wide" help={VISUALS_HELP[visualsOf(s)]}>
          <Select value={visualsOf(s)} onChange={(e) => isVisuals(e.target.value) && setS({ ...s, visuals: e.target.value })} options={VISUALS.map((v) => ({ value: v, label: VISUALS_LABEL[v] }))} />
        </Field>
        <Field label="Channel concept" className="wide" help="The idea of the channel: what it is, why someone watches a second video, what makes it different.">
          <Textarea className="projects-long-text" value={s.concept} onChange={(e) => setS({ ...s, concept: e.target.value })} />
        </Field>
        <div className="field wide">
          <span className="label">Recurring topics</span>
          <TagsInput label="Recurring topics" value={s.pillars} onChange={(pillars) => setS({ ...s, pillars })} placeholder="e.g. Strange animal habits" />
          <span className="help">The kinds of video this channel keeps making. Press Enter after each one.</span>
        </div>
        <Field label="Audience" className="wide">
          <Input placeholder="Who watches this channel" value={s.audience} onChange={(e) => setS({ ...s, audience: e.target.value })} />
        </Field>
        <Field label="Tone" className="wide">
          <Input placeholder="e.g. curious, fast, a little funny" value={s.tone} onChange={(e) => setS({ ...s, tone: e.target.value })} />
        </Field>
      </div>
      <div className="action-bar">
        <span className="small">{dirty ? "Unsaved changes." : "All changes saved."}</span>
        <Button type="submit" disabled={!dirty} pending={save.pending} pendingLabel="Saving…">
          Save settings
        </Button>
      </div>
    </form>
  );
}
