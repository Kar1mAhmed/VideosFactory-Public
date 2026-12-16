// What was made from an approved script: its voiceover (playable here) and its video.
import { Link } from "react-router-dom";
import type { ScriptView } from "../../../../../shared/contracts/scripts";
import { buttonClass } from "../../../ui";
import { voiceoverFileUrl } from "../../media";

export interface ScriptMadeProps {
  script: ScriptView;
}

export function ScriptMade({ script: s }: ScriptMadeProps) {
  if (!s.voiceover && !s.video) return null;
  return (
    <div className="sc-made">
      {s.voiceover ? (
        <div className="sc-made-voice">
          <span className="small muted">Voiceover: {s.voiceover.title}</span>
          {s.voiceover.hasFile ? (
            <audio controls preload="none" src={voiceoverFileUrl(s.voiceover.id)} />
          ) : (
            <span className="small muted">Audio not uploaded yet.</span>
          )}
        </div>
      ) : null}
      {s.video ? (
        <Link className={buttonClass({ variant: "ghost", size: "sm" })} to={`/projects/${s.projectId}/videos`}>
          Video: {s.video.title} ({s.video.status})
        </Link>
      ) : null}
    </div>
  );
}
