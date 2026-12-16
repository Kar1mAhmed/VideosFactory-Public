// One voiceover: the player (or the voice job's state), where it was used, the voice and settings
// that made it, the exact script sent, and Claude's notes.
import { Link } from "react-router-dom";
import type { VoiceoverListResponse, VoiceoverView } from "../../../../../shared/contracts/media";
import { mediaLength, fileSize, when } from "../../../lib/format";
import { useAction } from "../../../lib/hooks";
import { getQueryData, setQueryData } from "../../../lib/query";
import { Button, buttonClass, Modal, ScrollText, useConfirm } from "../../../ui";
import { removeVoiceover, voiceoverFileUrl, voiceoversKey } from "../api";

export interface VoiceoverDialogProps {
  voiceover: VoiceoverView;
  onClose: () => void;
}

export function VoiceoverDialog({ voiceover: vo, onClose }: VoiceoverDialogProps) {
  const confirm = useConfirm();
  const settings = Object.entries(vo.settings).map(([k, v]) => `${k.replace(/_/g, " ")} ${String(v)}`);
  const remove = useAction(() => removeVoiceover(vo.id), {
    success: "Voiceover removed",
    onSuccess: () => {
      for (const key of new Set([voiceoversKey(), voiceoversKey(vo.projectId)])) {
        const old = getQueryData<VoiceoverListResponse>(key);
        if (old) setQueryData<VoiceoverListResponse>(key, { voiceovers: old.voiceovers.filter((v) => v.id !== vo.id) });
      }
      onClose();
    },
  });
  const askRemove = async () => {
    if (await confirm("Remove voiceover", `"${vo.title}" leaves the list. A video already made with it is not affected.`)) void remove.run();
  };

  return (
    <Modal
      title={vo.title}
      size="lg"
      onClose={onClose}
      footer={
        <>
          <Button variant="danger" size="sm" className="modal-foot-start" pending={remove.pending} onClick={() => void askRemove()}>
            Remove voiceover
          </Button>
          {vo.hasFile ? (
            <a className={buttonClass({ variant: "ghost" })} href={voiceoverFileUrl(vo.id, true)}>
              Download
            </a>
          ) : null}
        </>
      }
    >
      {vo.hasFile ? (
        <audio className="media-audio" controls preload="none" src={voiceoverFileUrl(vo.id)} />
      ) : vo.jobStatus === "failed" ? (
        <p className="error">Generation failed: {vo.jobError}</p>
      ) : vo.jobStatus === "queued" || vo.jobStatus === "running" ? (
        <p className="muted">Generating on the voice models{vo.jobAccount ? ` (${vo.jobAccount})` : ""}. This usually takes one to three minutes.</p>
      ) : (
        <p className="muted">Claude registered this voiceover and has not uploaded the audio yet.</p>
      )}
      <p className="small muted">
        <Link to={`/projects/${vo.projectId}/voiceovers`}>{vo.projectName}</Link>.{vo.durationMs ? ` ${mediaLength(vo.durationMs)}.` : ""}
        {vo.hasFile ? ` ${fileSize(vo.size)}.` : ""} Made {when(vo.createdAt)}
        {vo.createdByName ? ` by ${vo.createdByName}` : ""}.{vo.videoTitle ? ` Used in the video "${vo.videoTitle}".` : ""}
      </p>
      <dl className="vm-facts">
        <dt>Voice</dt>
        <dd>
          {vo.voiceName || "Not recorded"}
          {vo.voiceId ? (
            <>
              {" "}
              <code>{vo.voiceId}</code>
            </>
          ) : null}
        </dd>
        <dt>Model</dt>
        <dd>{vo.model || "Not recorded"}</dd>
        <dt>Settings</dt>
        <dd>{settings.join(", ") || "Not recorded"}</dd>
      </dl>
      <div>
        <span className="label">Script as sent to the voice</span>
        <ScrollText>{vo.script}</ScrollText>
      </div>
      {vo.notes ? (
        <div>
          <span className="label">Notes from Claude</span>
          <p className="prose">{vo.notes}</p>
        </div>
      ) : null}
    </Modal>
  );
}
