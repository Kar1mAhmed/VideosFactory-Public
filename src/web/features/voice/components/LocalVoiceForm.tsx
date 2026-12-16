// English and German on the team's own voice models (run on Modal): which voice, and how it performs.
// The form edits only its own settings and saves only the ones changed (useServerDraft), so a change
// made elsewhere (the service switch, Claude, the Settings tab) is neither undone nor overwritten.
import type { FormEvent } from "react";
import type { ProjectSettings, ProjectView } from "../../../../../shared/contracts/projects";
import { localVoiceLanguage } from "../../../../../shared/domain/voice";
import { changedFields, useAction, useServerDraft } from "../../../lib/hooks";
import { useQuery } from "../../../lib/query";
import { Button, Field, NewerVersionNotice, Select, Textarea } from "../../../ui";
import { updateProject } from "../../projects";
import { LOCAL_VOICES_KEY, listLocalVoices } from "../api";
import type { VoiceProject } from "./VoiceTab";

export interface LocalVoiceFormProps {
  project: VoiceProject;
  onSaved: (p: ProjectView) => void;
}

type LocalVoice = Pick<ProjectSettings, "localVoice" | "voiceDirection">;
const localOf = (s: ProjectSettings): LocalVoice => ({ localVoice: s.localVoice, voiceDirection: s.voiceDirection });

export function LocalVoiceForm({ project, onSaved }: LocalVoiceFormProps) {
  const form = useServerDraft(localOf(project.settings), project.updatedAt);
  const s = form.draft;
  const set = (patch: Partial<LocalVoice>) => form.setDraft((cur) => ({ ...cur, ...patch }));
  const list = useQuery(LOCAL_VOICES_KEY, listLocalVoices, { staleTime: 300_000 });
  const lang = localVoiceLanguage(project.language) ?? "en";
  const voices = (list.data?.voices ?? []).filter((v) => v.language === lang);
  const fallback = list.data?.defaults[lang] ?? "";
  const save = useAction(() => updateProject(project.id, { settings: changedFields(form.base, s) }), {
    success: "Voice saved",
    onSuccess: (r) => {
      form.saved(localOf(r.project.settings), r.project.updatedAt);
      onSaved(r.project);
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (form.dirty) void save.run();
  };
  return (
    <form className="form" onSubmit={submit}>
      <p className="prose">
        This project's voiceovers are made on the team's own voice models (run on Modal). Claude makes them with <code>generate_voiceover</code>; you can also
        start one on the Voiceovers tab.
      </p>
      {form.newer ? (
        <NewerVersionNotice message="The project was changed meanwhile. Your edits are kept; saving sends only the fields you changed." onLoad={form.discard} />
      ) : null}
      <div className="form-grid">
        <Field label="Voice" help="Every voiceover of this project uses it unless someone picks another for one take.">
          <Select value={s.localVoice} onChange={(e) => set({ localVoice: e.target.value })}>
            <option value="">Default: {voices.find((v) => v.id === fallback)?.label ?? (fallback || "the language's voice")}</option>
            {voices.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Direction"
          help="How the voice should perform. The house style is a steady narrator with at most one or two stronger lines."
          className="wide"
        >
          <Textarea rows={4} value={s.voiceDirection} onChange={(e) => set({ voiceDirection: e.target.value })} />
        </Field>
      </div>
      <div className="row">
        <Button type="submit" disabled={!form.dirty} pending={save.pending}>
          Save voice
        </Button>
        {form.dirty ? <span className="small muted">Unsaved changes</span> : null}
      </div>
    </form>
  );
}
