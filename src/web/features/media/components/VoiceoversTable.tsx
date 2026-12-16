// Voiceovers as a table: play in the row, title with the script (or the job's state), project, voice
// and model, length, when made.
import { useMemo } from "react";
import type { VoiceoverView } from "../../../../../shared/contracts/media";
import { mediaLength, when } from "../../../lib/format";
import { Avatar, PlayButton, Table, TextButton, type Column } from "../../../ui";
import { voiceoverFileUrl } from "../api";

export interface VoiceoversTableProps {
  voiceovers: VoiceoverView[];
  inProject: boolean;
  onOpen: (id: string) => void;
}

const line = (v: VoiceoverView) =>
  v.jobStatus === "failed"
    ? `Generation failed: ${v.jobError}`
    : v.jobStatus === "queued" || v.jobStatus === "running"
      ? "Generating on the voice models…"
      : v.hasFile
        ? v.script
        : "Waiting for Claude to upload the audio.";

export function VoiceoversTable({ voiceovers, inProject, onOpen }: VoiceoversTableProps) {
  const columns = useMemo<Column<VoiceoverView>[]>(() => {
    const all: (Column<VoiceoverView> | null)[] = [
      {
        id: "play",
        header: <span className="sr">Play</span>,
        className: "t-play",
        label: "",
        cell: (v) => (v.hasFile ? <PlayButton src={voiceoverFileUrl(v.id)} label={v.title} /> : null),
      },
      {
        id: "voiceover",
        header: "Voiceover",
        main: true,
        cell: (v) => (
          <>
            <TextButton className="t-name" dir="auto" onClick={() => onOpen(v.id)}>
              {v.title}
            </TextButton>
            <span className={`t-sub two${v.jobStatus === "failed" ? " text-danger" : ""}`} dir="auto">
              {line(v)}
            </span>
          </>
        ),
      },
      inProject ? null : { id: "project", header: "Project", cell: (v) => v.projectName },
      {
        id: "voice",
        header: "Voice",
        cell: (v) => (
          <>
            {v.voiceName || v.voiceId || <span className="muted">Not recorded</span>}
            {v.model ? <span className="t-sub">{v.model}</span> : null}
          </>
        ),
      },
      { id: "length", header: "Length", numeric: true, cell: (v) => mediaLength(v.durationMs) || <span className="muted">Unknown</span> },
      {
        id: "made",
        header: "Made",
        cell: (v) => (
          <span className="muted">
            {v.createdByName ? (
              <span className="t-by">
                <Avatar name={v.createdByName} src={v.createdByAvatarUrl} size="xs" decorative />
                {v.createdByName}
              </span>
            ) : null}
            <span className="t-sub">{when(v.createdAt)}</span>
          </span>
        ),
      },
    ];
    return all.filter((c): c is Column<VoiceoverView> => c !== null);
  }, [inProject, onOpen]);
  return <Table className="media" caption="Voiceovers" rows={voiceovers} columns={columns} rowKey={(v) => v.id} onRowClick={(v) => onOpen(v.id)} />;
}
