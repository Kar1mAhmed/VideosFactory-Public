// Upload one or more audio files to the library. One file gets a name and description here; several
// are named after their files. A failure part way says how many went in and keeps the rest chosen.
import { useId, useRef, useState, type FormEvent } from "react";
import type { SoundKind } from "../../../../../shared/contracts/sounds";
import { titleFromFileName } from "../../../lib/format";
import { useAction } from "../../../lib/hooks";
import { errorMessage } from "../../../lib/http";
import { invalidate } from "../../../lib/query";
import { Button, Field, Input, Modal, Textarea } from "../../../ui";
import { SOUNDS_KEY, createSound, uploadSoundFile } from "../api";
import { KIND_WORDS } from "../labels";

/** The length of an audio file in ms, read by the browser; null when it cannot tell. */
const lengthOf = (file: File) =>
  new Promise<number | null>((resolve) => {
    const a = new Audio();
    const url = URL.createObjectURL(file);
    const done = (v: number | null) => {
      URL.revokeObjectURL(url);
      resolve(v);
    };
    a.preload = "metadata";
    a.onloadedmetadata = () => done(Number.isFinite(a.duration) ? Math.round(a.duration * 1000) : null);
    a.onerror = () => done(null);
    a.src = url;
  });

export interface AddSoundsDialogProps {
  kind: SoundKind;
  groups: string[];
  onClose: () => void;
}

export function AddSoundsDialog({ kind, groups, onClose }: AddSoundsDialogProps) {
  const w = KIND_WORDS[kind];
  const formId = useId();
  const listId = useId();
  const [files, setFiles] = useState<File[]>([]);
  const [f, setF] = useState({ name: "", description: "", category: "", source: "", license: "", credit: "" });
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const added = useRef(0);
  const one = files.length === 1;
  const set = (patch: Partial<typeof f>) => setF((cur) => ({ ...cur, ...patch }));

  const upload = useAction(
    async () => {
      added.current = 0;
      let current = "";
      try {
        for (const file of files) {
          current = file.name;
          setProgress(`Uploading ${added.current + 1} of ${files.length}: ${file.name}`);
          const stored = await uploadSoundFile(file);
          await createSound({
            kind,
            name: one && f.name.trim() ? f.name : titleFromFileName(file.name),
            description: one ? f.description : "",
            category: f.category,
            source: f.source,
            license: f.license,
            credit: f.credit,
            fileKey: stored.key,
            durationMs: await lengthOf(file),
          });
          added.current += 1;
        }
      } catch (err) {
        const done = added.current;
        if (done) setFiles((cur) => cur.slice(done));
        // Say which file failed (an upload error already starts with its name).
        const message = errorMessage(err, "Upload failed.");
        const named = message.startsWith(current) ? message : `${current}: ${message}`;
        throw new Error(`${named}${done ? ` ${done} of ${files.length} were added before that.` : ""}`);
      } finally {
        setProgress("");
        if (added.current) void invalidate(SOUNDS_KEY);
      }
      return added.current;
    },
    {
      success: (n) => (n === 1 ? `Added 1 ${w.one}` : `Added ${n} ${w.many}`),
      onSuccess: onClose,
      // The failure stays next to the files until the next try, with how many went in before it.
      toastError: false,
      onError: (err) => setError(errorMessage(err)),
    },
  );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!files.length) return setError("Choose at least one audio file.");
    setError(null);
    void upload.run();
  };

  return (
    <Modal
      title={kind === "music" ? "Add music" : "Add sound effects"}
      size="lg"
      onClose={onClose}
      footer={
        <>
          <span className="small muted modal-foot-start" role="status">
            {progress}
          </span>
          <Button type="submit" form={formId} pending={upload.pending}>
            {files.length > 1 ? `Add ${files.length} files` : kind === "music" ? "Add music" : "Add sound effect"}
          </Button>
        </>
      }
    >
      <form id={formId} className="stack" onSubmit={submit}>
        <Field label="Audio files" error={error} help="MP3, WAV, OGG, M4A, AAC or FLAC, up to 30 MB each. Choose several to add them in one go.">
          <Input
            type="file"
            multiple
            accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac"
            invalid={Boolean(error)}
            onChange={(e) => {
              const picked = [...(e.target.files ?? [])];
              setFiles(picked);
              setError(null);
              if (picked.length === 1) set({ name: titleFromFileName(picked[0].name) });
            }}
          />
        </Field>
        {files.length > 1 ? (
          <p className="small muted">
            {files.length} files chosen. Each is named after its file. Open one afterwards to write its description: Claude finds sounds by their description.
          </p>
        ) : null}
        <div className="form-grid">
          {one ? (
            <>
              <Field label="Name">
                <Input value={f.name} onChange={(e) => set({ name: e.target.value })} />
              </Field>
              <Field label={w.group}>
                <Input list={listId} value={f.category} onChange={(e) => set({ category: e.target.value })} />
              </Field>
              <Field label="Description" help="What it sounds like and when to use it." className="wide">
                <Textarea rows={3} value={f.description} onChange={(e) => set({ description: e.target.value })} />
              </Field>
            </>
          ) : (
            <Field label={`${w.group} for all of them (optional)`}>
              <Input list={listId} value={f.category} onChange={(e) => set({ category: e.target.value })} />
            </Field>
          )}
          <Field label="Source" help="Where the files came from.">
            <Input placeholder="e.g. ElevenLabs, Pixabay, recorded in-house" value={f.source} onChange={(e) => set({ source: e.target.value })} />
          </Field>
          <Field label="Licence">
            <Input placeholder="e.g. CC0, Pixabay Content License" value={f.license} onChange={(e) => set({ license: e.target.value })} />
          </Field>
          {kind === "music" ? (
            <Field label="Artist or credit">
              <Input value={f.credit} onChange={(e) => set({ credit: e.target.value })} />
            </Field>
          ) : null}
        </div>
        <datalist id={listId}>
          {groups.map((g) => (
            <option key={g} value={g} />
          ))}
        </datalist>
      </form>
    </Modal>
  );
}
