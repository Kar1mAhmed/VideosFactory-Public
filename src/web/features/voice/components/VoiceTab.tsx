// A project's Voice tab. English and German projects choose the service (the team's voice models on
// Modal, or ElevenLabs); the choice takes effect at once. Then the settings of that service.
import { useState } from "react";
import type { ProjectSettings, ProjectView } from "../../../../../shared/contracts/projects";
import { VOICE_PROVIDER_LABEL, localVoiceLanguage, voiceProviderOf, type VoiceProvider } from "../../../../../shared/domain/voice";
import { useAction } from "../../../lib/hooks";
import { Tabs } from "../../../ui";
import { updateProject } from "../../projects";
import { ElevenVoiceForm } from "./ElevenVoiceForm";
import { LocalVoiceForm } from "./LocalVoiceForm";

/** What the Voice tab needs of a project. */
export interface VoiceProject {
  id: string;
  language: string;
  settings: ProjectSettings;
  /** The version the forms' drafts start from. */
  updatedAt: string;
}

export interface VoiceTabProps {
  project: VoiceProject;
  /** Called with the saved project after every change. */
  onSaved: (p: ProjectView) => void;
}

export function VoiceTab({ project, onSaved }: VoiceTabProps) {
  const saved = voiceProviderOf(project.language, project.settings);
  // The service shows as chosen at once; it goes back if the save fails.
  const [choosing, setChoosing] = useState<VoiceProvider | null>(null);
  const provider = choosing ?? saved;
  const canChoose = Boolean(localVoiceLanguage(project.language));

  const save = useAction(
    async (next: VoiceProvider) => {
      const r = await updateProject(project.id, { settings: { voiceProvider: next } });
      onSaved(r.project);
      return next;
    },
    { success: (next) => `Voiceovers now use ${VOICE_PROVIDER_LABEL[next]}` },
  );
  const choose = async (next: VoiceProvider) => {
    if (next === provider || choosing) return;
    setChoosing(next);
    await save.run(next);
    setChoosing(null);
  };

  return (
    <div className="stack voice-tab">
      {canChoose ? (
        <div className="row">
          <span className="small muted">Voiceovers are made with</span>
          <Tabs<VoiceProvider>
            label="Voice service"
            size="sm"
            value={provider}
            onChange={(p) => void choose(p)}
            items={(["modal", "elevenlabs"] as const).map((p) => ({ id: p, label: VOICE_PROVIDER_LABEL[p] }))}
          />
        </div>
      ) : null}
      {provider === "modal" ? (
        <LocalVoiceForm key="modal" project={project} onSaved={onSaved} />
      ) : (
        <ElevenVoiceForm key="elevenlabs" project={project} onSaved={onSaved} />
      )}
    </div>
  );
}
