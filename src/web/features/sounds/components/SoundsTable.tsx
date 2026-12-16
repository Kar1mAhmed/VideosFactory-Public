// One page of the sound library: play in the row, the name and description, group, length,
// source, how often Claude used it. The order comes from the server, so no column sorts here.
import { useMemo } from "react";
import type { SoundKind, SoundView } from "../../../../../shared/contracts/sounds";
import { clock, when } from "../../../lib/format";
import { Chip, PlayButton, Table, TextButton, type Column } from "../../../ui";
import { soundFileUrl } from "../api";
import { KIND_WORDS, times } from "../labels";

export interface SoundsTableProps {
  kind: SoundKind;
  sounds: SoundView[];
  onOpen: (id: string) => void;
}

export function SoundsTable({ kind, sounds, onOpen }: SoundsTableProps) {
  const group = KIND_WORDS[kind].group;
  const columns = useMemo<Column<SoundView>[]>(
    () => [
      {
        id: "play",
        header: <span className="sr">Play</span>,
        className: "t-play",
        label: "",
        cell: (s) => (s.hasFile ? <PlayButton src={soundFileUrl(s.id)} label={s.name} /> : null),
      },
      {
        id: "name",
        header: "Name",
        main: true,
        cell: (s) => (
          <>
            <TextButton className="t-name" dir="auto" onClick={() => onOpen(s.id)}>
              {s.name}
            </TextButton>
            <span className="t-sub two" dir="auto">
              {s.hasFile ? s.description || "No description yet. Claude finds sounds by their description." : "Waiting for Claude to upload the file."}
            </span>
            <code className="t-slug" title={s.slug}>
              {s.slug}
            </code>
          </>
        ),
      },
      { id: "group", header: group, className: "sounds-col-group", cell: (s) => s.category || <span className="muted">None</span> },
      {
        id: "length",
        header: "Length",
        className: "sounds-col-length",
        cell: (s) => (
          <span className="sounds-length">
            {clock(s.durationMs) || <span className="muted">Unknown</span>}
            {s.isLoop ? <Chip tone="soft">Loop</Chip> : null}
          </span>
        ),
      },
      {
        id: "source",
        header: "Source",
        className: "sounds-col-source",
        cell: (s) => (
          <>
            {s.source ? (
              <span className="t-clip" title={s.source}>
                {s.source}
              </span>
            ) : (
              <span className="muted">Not recorded</span>
            )}
            {s.credit ? (
              <span className="t-sub" title={s.credit}>
                {s.credit}
              </span>
            ) : null}
          </>
        ),
      },
      {
        id: "used",
        header: "Used",
        label: "Used by Claude",
        className: "sounds-col-used",
        cell: (s) => (s.useCount ? times(s.useCount) : <span className="muted">Not yet</span>),
      },
      { id: "added", header: "Added", className: "sounds-col-added muted", cell: (s) => when(s.createdAt) },
    ],
    [group, onOpen],
  );
  return <Table className="sounds" caption={KIND_WORDS[kind].tab} rows={sounds} columns={columns} rowKey={(s) => s.id} onRowClick={(s) => onOpen(s.id)} />;
}
