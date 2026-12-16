// The ElevenLabs voice a project uses: a sample to play, its name and facts, and the button that
// opens the voice picker.
import type { VoiceView } from "../../../../../shared/contracts/voice";
import { Button, Card, PlayButton } from "../../../ui";
import { voiceFacts } from "../labels";

export interface CurrentVoiceCardProps {
  voiceId: string;
  voiceName: string;
  /** What ElevenLabs says about the voice, when it could be looked up. */
  voice: VoiceView | null;
  /** False when there is no ElevenLabs key: voices cannot be searched. */
  canSearch: boolean;
  onChoose: () => void;
}

export function CurrentVoiceCard({ voiceId, voiceName, voice, canSearch, onChoose }: CurrentVoiceCardProps) {
  const facts = voice ? voiceFacts(voice) : [];
  return (
    <Card className="voice-current">
      <div className="voice-current-main">
        {voice?.previewUrl ? <PlayButton src={voice.previewUrl} label={`a sample of ${voice.name}`} /> : null}
        <div className="min-0">
          <strong>{voiceId ? voiceName || voice?.name || "Voice without a name" : "No voice chosen yet"}</strong>
          <p className="small muted">
            {voiceId ? (
              <>
                {facts.length ? `${facts.join(", ")}. ` : ""}
                Voice id <code>{voiceId}</code>
              </>
            ) : (
              "Claude will ask before it generates a voiceover."
            )}
          </p>
        </div>
      </div>
      {canSearch ? (
        <Button variant="ghost" size="sm" onClick={onChoose}>
          {voiceId ? "Change voice" : "Choose a voice"}
        </Button>
      ) : null}
    </Card>
  );
}
