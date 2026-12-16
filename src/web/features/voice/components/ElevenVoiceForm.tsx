// ElevenLabs: the key the project is billed on, the voice, the model and how it performs. Claude reads
// these settings in the brief and uses exactly this voice.
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import type { ProjectSettings, ProjectView } from "../../../../../shared/contracts/projects";
import { changedFields, useAction, useServerDraft } from "../../../lib/hooks";
import { useQuery } from "../../../lib/query";
import { useIsCreator } from "../../auth";
import { Button, Field, Input, NewerVersionNotice, Select, stopPlayback, Textarea } from "../../../ui";
import { updateProject } from "../../projects";
import { KEYS_KEY, listKeys } from "../../settings";
import { getVoice, searchVoices, voiceKey, voicesKey } from "../api";
import { ELEVEN_MODELS, SEARCH_LANGUAGE } from "../labels";
import { CurrentVoiceCard } from "./CurrentVoiceCard";
import { VoicePicker } from "./VoicePicker";
import type { VoiceProject } from "./VoiceTab";

export interface ElevenVoiceFormProps {
  project: VoiceProject;
  onSaved: (p: ProjectView) => void;
}

type ElevenVoice = Pick<ProjectSettings, "voiceKeyId" | "voiceId" | "voiceName" | "voiceModel" | "voiceStability" | "voiceSimilarity" | "voiceDirection">;
const elevenOf = (s: ProjectSettings): ElevenVoice => ({
  voiceKeyId: s.voiceKeyId,
  voiceId: s.voiceId,
  voiceName: s.voiceName,
  voiceModel: s.voiceModel,
  voiceStability: s.voiceStability,
  voiceSimilarity: s.voiceSimilarity,
  voiceDirection: s.voiceDirection,
});

export function ElevenVoiceForm({ project, onSaved }: ElevenVoiceFormProps) {
  // Only this form's settings, saved only when changed: the service switch or Claude changing
  // another setting meanwhile is neither undone nor overwritten.
  const form = useServerDraft(elevenOf(project.settings), project.updatedAt);
  const s = form.draft;
  const [picking, setPicking] = useState(false);
  // The current voice's sample stops when the tab is left.
  useEffect(() => stopPlayback, []);
  const set = (patch: Partial<ElevenVoice>) => form.setDraft((cur) => ({ ...cur, ...patch }));
  // Voice lookups use the key chosen in the form (saved or not), else the default key.
  const keyId = s.voiceKeyId;
  // A creator does not see the team's keys: lookups use the project's key, else the default one.
  const keys = useQuery(useIsCreator() ? null : KEYS_KEY, listKeys);
  const elevenKeys = (keys.data?.keys ?? []).filter((k) => k.provider === "elevenlabs");
  const defaultKey = elevenKeys.find((k) => k.isDefault);
  const current = useQuery(s.voiceId ? voiceKey(s.voiceId, keyId) : null, () => getVoice(s.voiceId, keyId).catch(() => ({ configured: true, voice: null })), {
    staleTime: 300_000,
  });
  const account = { source: "account" as const, search: "", language: "", gender: "", keyId };
  const state = useQuery(voicesKey(account), () => searchVoices(account), { staleTime: 300_000 });
  const configured = state.data?.configured ?? current.data?.configured ?? true;
  const dirty = form.dirty;

  const save = useAction(() => updateProject(project.id, { settings: changedFields(form.base, s) }), {
    success: "Voice saved",
    onSuccess: (r) => {
      form.saved(elevenOf(r.project.settings), r.project.updatedAt);
      onSaved(r.project);
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (dirty) void save.run();
  };

  return (
    <form className="form" onSubmit={submit}>
      <p className="prose">The voice every voiceover for this project is made with. Claude reads these settings in the brief and uses exactly this voice.</p>
      {form.newer ? (
        <NewerVersionNotice message="The project was changed meanwhile. Your edits are kept; saving sends only the fields you changed." onLoad={form.discard} />
      ) : null}
      <div className="form-grid">
        <Field label="ElevenLabs key" help="The account this project's voiceovers are made and billed on. Keys are added under Settings, Configuration.">
          <Select value={s.voiceKeyId} onChange={(e) => set({ voiceKeyId: e.target.value })}>
            <option value="">{defaultKey ? `Default: ${defaultKey.name}` : elevenKeys.length ? "Default key" : "No keys added yet"}</option>
            {elevenKeys.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name} ({k.hint})
              </option>
            ))}
            {s.voiceKeyId && keys.data && !elevenKeys.some((k) => k.id === s.voiceKeyId) ? (
              <option value={s.voiceKeyId}>A removed key (the default is used)</option>
            ) : null}
          </Select>
        </Field>
        <div className="field voice-keys-link">
          <Link to="/configuration" className="small">
            Manage keys
          </Link>
        </div>
      </div>
      <CurrentVoiceCard
        voiceId={s.voiceId}
        voiceName={s.voiceName}
        voice={current.data?.voice ?? null}
        canSearch={configured}
        onChoose={() => setPicking(true)}
      />
      {!configured ? (
        <p className="small muted">
          Searching and previewing voices needs an ElevenLabs key. Add one under <Link to="/configuration">Settings, Configuration</Link>; until then, paste a
          voice id below.
        </p>
      ) : null}
      <div className="form-grid">
        <Field label="Voice id" help="From ElevenLabs. Filled in when you choose a voice.">
          <Input className="mono" value={s.voiceId} onChange={(e) => set({ voiceId: e.target.value.trim() })} />
        </Field>
        <Field label="Voice name" help="A name people here recognise.">
          <Input value={s.voiceName} onChange={(e) => set({ voiceName: e.target.value })} />
        </Field>
        <Field label="Model">
          <Select value={s.voiceModel} onChange={(e) => set({ voiceModel: e.target.value })}>
            {ELEVEN_MODELS.some((m) => m.value === s.voiceModel) ? null : <option value={s.voiceModel}>{s.voiceModel}</option>}
            {ELEVEN_MODELS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Stability" help="Lower is more expressive and less predictable. Higher is steadier and flatter.">
          <span className="range-row">
            <input type="range" min={0} max={1} step={0.05} value={s.voiceStability} onChange={(e) => set({ voiceStability: Number(e.target.value) })} />
            <output>{s.voiceStability.toFixed(2)}</output>
          </span>
        </Field>
        <Field label="Similarity" help="How closely the result keeps to the original voice.">
          <span className="range-row">
            <input type="range" min={0} max={1} step={0.05} value={s.voiceSimilarity} onChange={(e) => set({ voiceSimilarity: Number(e.target.value) })} />
            <output>{s.voiceSimilarity.toFixed(2)}</output>
          </span>
        </Field>
        <Field
          label="Direction"
          help="How the voice should perform: pace, energy, dialect, what to avoid. Claude follows it when it writes the audio tags."
          className="wide"
        >
          <Textarea
            rows={4}
            placeholder="e.g. Fast and warm, like telling a friend a story. Real Egyptian street dialect, not formal Arabic. Laugh on the punchline."
            value={s.voiceDirection}
            onChange={(e) => set({ voiceDirection: e.target.value })}
          />
        </Field>
      </div>
      <div className="row">
        <Button type="submit" disabled={!dirty} pending={save.pending}>
          Save voice
        </Button>
        {dirty ? <span className="small muted">Unsaved changes</span> : null}
      </div>
      {picking ? (
        <VoicePicker
          keyId={keyId}
          language={SEARCH_LANGUAGE[project.language] ?? ""}
          onClose={() => setPicking(false)}
          onPick={(v) => {
            set({ voiceId: v.id, voiceName: v.name });
            setPicking(false);
          }}
        />
      ) : null}
    </form>
  );
}
