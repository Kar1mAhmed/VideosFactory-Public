// The project's social media branding: the channel name viewers see, handles, bio and description,
// logo idea, colours, fonts and the logo and banner files. Claude fills it in through update_project
// (branding) and add_branding_file; people can edit everything here.
import type { FormEvent } from "react";
import { BIO_LIMITS, type Branding, type BrandFile } from "../../../../../../shared/domain/branding";
import type { ProjectSetup, ProjectView } from "../../../../../../shared/contracts/projects";
import { changedFields, useAction, useServerDraft } from "../../../../lib/hooks";
import { Button, Field, Input, NewerVersionNotice, Textarea } from "../../../../ui";
import { updateProject } from "../../api";
import { BrandFiles } from "../branding/BrandFiles";
import { BrandingWithClaude } from "../branding/BrandingWithClaude";
import { BrandPreview } from "../branding/BrandPreview";
import { ColorList } from "../branding/ColorList";
import { FontList } from "../branding/FontList";
import { HandlesList } from "../branding/HandlesList";

export interface BrandingTabProps {
  project: ProjectView;
  onSaved: (project: ProjectView, setup?: ProjectSetup) => void;
}

type BrandingText = Omit<Branding, "files">;

/** The text of the branding, without the files (they are saved on their own, at once). */
const textOf = ({ files: _files, ...rest }: Branding): BrandingText => rest;

export function BrandingTab({ project, onSaved }: BrandingTabProps) {
  // Claude (or another tab) changed the project: its branding shows unless there are unsaved edits,
  // and a save sends only the fields changed here.
  const form = useServerDraft(textOf(project.branding), project.updatedAt);
  const t = form.draft;
  const b: Branding = { ...t, files: project.branding.files };
  const setB = (next: Branding | ((cur: Branding) => Branding)) =>
    form.setDraft((cur) => textOf(typeof next === "function" ? next({ ...cur, files: project.branding.files }) : next));
  const dirty = form.dirty;
  const bioLen = [...b.bio].length;

  const save = useAction(() => updateProject(project.id, { branding: changedFields(form.base, t) }), {
    success: "Branding saved",
    onSuccess: (saved) => {
      form.saved(textOf(saved.project.branding), saved.project.updatedAt);
      onSaved(saved.project, saved.setup);
    },
  });
  const saveFiles = async (files: BrandFile[]) => {
    const saved = await updateProject(project.id, { branding: { files } });
    onSaved(saved.project, saved.setup);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (dirty) void save.run();
  };

  return (
    <div className="stack projects-branding">
      <div className="projects-branding-intro">
        <p className="muted prose">
          How the channel shows up on social media. The channel name is what viewers see; it can differ from the project name ({project.name}). Claude uses it wherever a video names the channel.
        </p>
        <BrandingWithClaude project={project} />
      </div>

      <BrandPreview project={project} branding={b} />

      <form className="form" onSubmit={submit}>
        {form.newer ? <NewerVersionNotice message="The branding was changed meanwhile. Your edits are kept; saving sends only the fields you changed." onLoad={form.discard} /> : null}
        <div className="form-grid">
          <Field label="Channel name" help="What viewers see on every platform, in the channel's language.">
            <Input dir="auto" value={b.channelName} onChange={(e) => setB({ ...b, channelName: e.target.value })} placeholder="The name on the profile" />
          </Field>
          <Field label="Tagline" help="One short line, e.g. under the name on a banner.">
            <Input dir="auto" value={b.tagline} onChange={(e) => setB({ ...b, tagline: e.target.value })} />
          </Field>
          <HandlesList handles={b.handles} onChange={(handles) => setB((cur) => ({ ...cur, handles }))} />
          <Field label="Bio" className="wide" help={`${bioLen} characters. Limits: ${BIO_LIMITS.map((l) => `${l.platform} ${l.chars}`).join(", ")}.`}>
            <Textarea dir="auto" className="projects-short-text" value={b.bio} onChange={(e) => setB({ ...b, bio: e.target.value })} />
          </Field>
          {bioLen > 80 ? (
            <p className="small muted wide projects-bio-warn">
              {BIO_LIMITS.filter((l) => bioLen > l.chars)
                .map((l) => l.platform)
                .join(" and ")}{" "}
              will cut this bio. Write a shorter version for {bioLen > 150 ? "them" : "it"} in the notes.
            </p>
          ) : null}
          <Field label="Channel description" className="wide" help="The long description for YouTube and Facebook.">
            <Textarea dir="auto" className="projects-long-text" value={b.description} onChange={(e) => setB({ ...b, description: e.target.value })} />
          </Field>
          <Field label="Logo idea" className="wide" help="What the logo is and why, and how to use it.">
            <Textarea dir="auto" className="projects-mid-text" value={b.logoConcept} onChange={(e) => setB({ ...b, logoConcept: e.target.value })} />
          </Field>
          <ColorList value={b.colors} onChange={(colors) => setB({ ...b, colors })} />
          <FontList value={b.fonts} onChange={(fonts) => setB({ ...b, fonts })} />
          <Field label="Notes" className="wide" help="Names that were rejected, handles that were taken, where the source files live.">
            <Textarea dir="auto" className="projects-short-text" value={b.notes} onChange={(e) => setB({ ...b, notes: e.target.value })} />
          </Field>
        </div>
        <Button type="submit" className="self-start" disabled={!dirty} pending={save.pending} pendingLabel="Saving…">
          {dirty ? "Save branding" : "Saved"}
        </Button>
      </form>

      <BrandFiles files={b.files} onSave={saveFiles} />
    </div>
  );
}
