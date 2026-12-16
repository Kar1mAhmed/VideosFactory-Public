// Start a voiceover on the team's voice models (English and German projects): a title, a voice (the
// project's by default) and the text, one line per beat.
import { useId, useState, type FormEvent } from "react";
import { localVoiceLanguage } from "../../../../../shared/domain/voice";
import { wholeNumber } from "../../../lib/format";
import { useAction } from "../../../lib/hooks";
import { useQuery } from "../../../lib/query";
import { Button, Field, Input, Modal, Select, Textarea } from "../../../ui";
import { LOCAL_VOICES_KEY, generateVoiceover, listLocalVoices } from "../api";

/** The longest text one take accepts. */
const MAX_TEXT = 5000;

export interface GenerateVoiceoverDialogProps {
  projectId: string;
  language: string;
  onClose: () => void;
  /** Called once the job has started (refresh the list). */
  onStarted: () => void;
}

export function GenerateVoiceoverDialog({ projectId, language, onClose, onStarted }: GenerateVoiceoverDialogProps) {
  const formId = useId();
  const list = useQuery(LOCAL_VOICES_KEY, listLocalVoices, { staleTime: 300_000 });
  const lang = localVoiceLanguage(language) ?? "en";
  const voices = (list.data?.voices ?? []).filter((v) => v.language === lang);
  const [f, setF] = useState({ title: "", text: "", voice: "" });
  const chosen = voices.find((v) => v.id === f.voice);
  // No maxLength on the field: it would cut a pasted script without a word. Too long is said instead.
  const tooLong = f.text.length > MAX_TEXT;
  const ready = Boolean(f.title.trim() && f.text.trim()) && !tooLong;
  const start = useAction(() => generateVoiceover({ project: projectId, title: f.title, text: f.text, ...(f.voice ? { voice: f.voice } : {}) }), {
    success: "Voiceover started",
    onSuccess: () => {
      onStarted();
      onClose();
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (ready) void start.run();
  };
  return (
    <Modal
      title="Generate voiceover"
      size="lg"
      onClose={onClose}
      footer={
        <>
          <span className={tooLong ? "small voice-count" : "small muted voice-count"} role={tooLong ? "alert" : undefined}>
            {wholeNumber(f.text.length)} of {wholeNumber(MAX_TEXT)} characters{tooLong ? ". Shorten the text to generate it." : ""}
          </span>
          <Button type="submit" form={formId} disabled={!ready} pending={start.pending}>
            Generate
          </Button>
        </>
      }
    >
      <form id={formId} className="form" onSubmit={submit}>
        <Field label="Title">
          <Input required autoFocus placeholder="e.g. Cable video, take 1" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        </Field>
        <Field label="Voice" help="Empty uses the project's voice from its Voice tab.">
          <Select value={f.voice} onChange={(e) => setF({ ...f, voice: e.target.value })}>
            <option value="">Project voice</option>
            {voices.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Text"
          help={`One line per sentence or beat; each line gets a short pause after it.${chosen?.tags.length ? ` This voice understands ${chosen.tags.join(" ")}.` : ""}`}
        >
          <Textarea required rows={9} value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} />
        </Field>
      </form>
    </Modal>
  );
}
