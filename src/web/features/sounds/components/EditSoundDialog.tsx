// One sound opened from the library: the player, what Claude knows it by, and its details to edit.
// Removing it asks first and says what happens to videos already made with it.
import { useId, useState, type FormEvent } from "react";
import { SOUND_KINDS, type SoundView } from "../../../../../shared/contracts/sounds";
import { clock, fileSize, when } from "../../../lib/format";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Button, Field, Input, Modal, Select, Switch, TagsInput, Textarea, buttonClass, useConfirm } from "../../../ui";
import { SOUNDS_KEY, removeSound, saveSound, soundFileUrl } from "../api";
import { KIND_WORDS, times } from "../labels";

export interface EditSoundDialogProps {
  sound: SoundView;
  groups: string[];
  onClose: () => void;
}

export function EditSoundDialog({ sound, groups, onClose }: EditSoundDialogProps) {
  const confirm = useConfirm();
  const formId = useId();
  const listId = useId();
  const [f, setF] = useState(sound);
  const set = (patch: Partial<SoundView>) => setF((cur) => ({ ...cur, ...patch }));
  const w = KIND_WORDS[f.kind];
  const done = () => {
    void invalidate(SOUNDS_KEY);
    onClose();
  };

  const save = useAction(
    () =>
      saveSound(sound.id, {
        kind: f.kind,
        name: f.name,
        description: f.description,
        category: f.category,
        tags: f.tags,
        isLoop: f.isLoop,
        source: f.source,
        sourceUrl: f.sourceUrl,
        license: f.license,
        credit: f.credit,
        notes: f.notes,
      }),
    { success: "Saved", onSuccess: done },
  );
  const remove = useAction(() => removeSound(sound.id), { success: "Removed from the library", onSuccess: done });
  const askRemove = async () => {
    if (await confirm("Remove sound", `"${sound.name}" leaves the library and Claude can no longer pick it. Videos already made with it are not affected.`))
      void remove.run();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void save.run();
  };

  return (
    <Modal
      title={sound.name}
      size="lg"
      onClose={onClose}
      footer={
        <>
          <Button variant="danger" size="sm" className="modal-foot-start" pending={remove.pending} onClick={() => void askRemove()}>
            Remove sound
          </Button>
          {sound.hasFile ? (
            <a className={buttonClass({ variant: "ghost" })} href={soundFileUrl(sound.id, true)}>
              Download
            </a>
          ) : null}
          <Button type="submit" form={formId} pending={save.pending}>
            Save
          </Button>
        </>
      }
    >
      <form id={formId} className="stack" onSubmit={submit}>
        {sound.hasFile ? (
          <audio className="sounds-player" controls preload="none" src={soundFileUrl(sound.id)} />
        ) : (
          <p className="muted">Claude registered this sound and has not uploaded its file yet.</p>
        )}
        <p className="small muted">
          Claude asks for it as <code>{sound.slug}</code>.{sound.durationMs ? ` ${clock(sound.durationMs)}.` : ""}
          {sound.hasFile ? ` ${fileSize(sound.size)}.` : ""}
          {sound.loudnessLufs != null ? ` ${sound.loudnessLufs} LUFS.` : ""} Added {when(sound.createdAt)}
          {sound.createdByName ? ` by ${sound.createdByName}` : ""}.{" "}
          {sound.useCount ? `Used by Claude ${times(sound.useCount)}, last ${when(sound.lastUsedAt ?? sound.createdAt)}.` : "Not used by Claude yet."}
        </p>
        <div className="form-grid">
          <Field label="Name">
            <Input required value={f.name} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <Field label={w.group}>
            <Input list={listId} value={f.category} onChange={(e) => set({ category: e.target.value })} />
          </Field>
          <Field label="Description" help="What it sounds like and when to use it. This is how Claude finds it." className="wide">
            <Textarea rows={3} value={f.description} onChange={(e) => set({ description: e.target.value })} />
          </Field>
          <Field label="Tags" className="wide">
            <TagsInput value={f.tags} onChange={(tags) => set({ tags })} placeholder="Type a tag and press Enter" />
          </Field>
          <Field label="Mixing notes" help="Where the peak lands, a suggested level, anything to know before using it." className="wide">
            <Textarea rows={2} value={f.notes} onChange={(e) => set({ notes: e.target.value })} />
          </Field>
          <Field label="Kind">
            <Select
              value={f.kind}
              onChange={(e) => set({ kind: e.target.value as SoundView["kind"] })}
              options={SOUND_KINDS.map((k) => ({ value: k, label: k === "sfx" ? "Sound effect" : "Music" }))}
            />
          </Field>
          <div className="field">
            <span className="label">Made to loop</span>
            <Switch label={f.isLoop ? "Yes: a bed or ambience" : "No: plays once"} checked={f.isLoop} onChange={(isLoop) => set({ isLoop })} />
          </div>
          <Field label="Source">
            <Input value={f.source} onChange={(e) => set({ source: e.target.value })} />
          </Field>
          <Field label="Licence">
            <Input value={f.license} onChange={(e) => set({ license: e.target.value })} />
          </Field>
          <Field label="Artist or credit">
            <Input value={f.credit} onChange={(e) => set({ credit: e.target.value })} />
          </Field>
          <Field label="Source page">
            <Input type="url" placeholder="https://" value={f.sourceUrl} onChange={(e) => set({ sourceUrl: e.target.value })} />
          </Field>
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
