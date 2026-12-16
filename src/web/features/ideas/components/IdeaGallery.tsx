// An idea's pictures: the one shown large, the thumbnails (click to show), Add, and for the shown one
// Make this the cover and Remove picture. Cover and removal show at once and roll back on failure.
import { useRef, useState } from "react";
import { MAX_IDEA_IMAGES, type IdeaDetail } from "../../../../../shared/contracts/ideas";
import { useAction } from "../../../lib/hooks";
import { optimisticUpdate } from "../../../lib/query";
import { Button, Chip, EmptyState, FileInput, Pressable, Spinner, useConfirm } from "../../../ui";
import { addIdeaImage, ideaImageUrl, ideaKey, removeIdeaImage, updateIdea, uploadIdeaPicture } from "../api";
import { storeIdea } from "../hooks";
import { PICTURE_TYPES } from "./PicturePicker";

export interface IdeaGalleryProps {
  detail: IdeaDetail;
}

export function IdeaGallery({ detail }: IdeaGalleryProps) {
  const { idea: i, images } = detail;
  const confirm = useConfirm();
  const picker = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const shown = images.find((m) => m.id === picked) ?? images.find((m) => m.id === i.coverId) ?? images[0];
  const key = ideaKey(i.number);
  // `undo` takes back only this change, so a note or picture added meanwhile stays.
  const change = (patch: (d: IdeaDetail) => IdeaDetail, save: () => Promise<IdeaDetail>, undo: (d: IdeaDetail) => IdeaDetail) =>
    optimisticUpdate<IdeaDetail, IdeaDetail>(
      key,
      (old) => patch(old ?? detail),
      save,
      (cur) => undo(cur ?? detail),
    );

  const add = useAction(
    async (files: File[]) => {
      let last: IdeaDetail | undefined;
      for (const file of files) last = await addIdeaImage(i.number, await uploadIdeaPicture(file));
      return { last, count: files.length };
    },
    {
      success: (r) => (r.count > 1 ? `Added ${r.count} pictures` : "Added the picture"),
      onSuccess: (r) => r.last && storeIdea(r.last),
    },
  );
  const makeCover = useAction(
    (imageId: string) => {
      const was = i.coverId;
      return change(
        (d) => ({ ...d, idea: { ...d.idea, coverId: imageId } }),
        () => updateIdea(i.number, { coverId: imageId }),
        (d) => (d.idea.coverId === imageId ? { ...d, idea: { ...d.idea, coverId: was } } : d),
      );
    },
    { success: "Cover changed", onSuccess: storeIdea },
  );
  const remove = useAction(
    (imageId: string) => {
      const at = images.findIndex((m) => m.id === imageId);
      const image = images[at];
      return change(
        (d) => ({ ...d, images: d.images.filter((m) => m.id !== imageId), idea: { ...d.idea, imageCount: Math.max(0, d.idea.imageCount - 1) } }),
        () => removeIdeaImage(i.number, imageId),
        (d) =>
          !image || d.images.some((m) => m.id === imageId)
            ? d
            : { ...d, images: [...d.images.slice(0, at), image, ...d.images.slice(at)], idea: { ...d.idea, imageCount: d.idea.imageCount + 1 } },
      );
    },
    { success: "Picture removed", onSuccess: storeIdea },
  );
  const askRemove = async (imageId: string) => {
    if (!(await confirm("Remove picture", "The picture leaves this idea.", true))) return;
    setPicked(null);
    void remove.run(imageId);
  };

  return (
    <div className="stack">
      {shown ? (
        <span className="idea-preview">
          <img src={ideaImageUrl(shown.id)} alt={shown.caption || i.title} />
        </span>
      ) : (
        <EmptyState compact title="No pictures yet">
          <p className="muted">Add a screenshot or two of the reel.</p>
        </EmptyState>
      )}
      <div className="idea-thumbs">
        {images.map((m) => (
          <Pressable
            key={m.id}
            className={`idea-thumb${shown?.id === m.id ? " active" : ""}`}
            onClick={() => setPicked(m.id)}
            aria-pressed={shown?.id === m.id}
            aria-label={`Show picture ${m.position + 1}`}
          >
            <img src={ideaImageUrl(m.id)} alt="" loading="lazy" />
            {m.id === i.coverId ? (
              <Chip tone="ink" size="xs">
                Cover
              </Chip>
            ) : null}
          </Pressable>
        ))}
        {images.length < MAX_IDEA_IMAGES ? (
          <Pressable className="idea-thumb add" aria-busy={add.pending || undefined} onClick={() => !add.pending && picker.current?.click()}>
            {add.pending ? <Spinner size="sm" label="Uploading" /> : <span>+ Add</span>}
          </Pressable>
        ) : null}
        <FileInput
          ref={picker}
          aria-label="Picture files"
          multiple
          accept={PICTURE_TYPES}
          hidden
          onChange={(e) => {
            const files = [...(e.target.files ?? [])].slice(0, MAX_IDEA_IMAGES - images.length);
            e.target.value = "";
            if (files.length) void add.run(files);
          }}
        />
      </div>
      {shown ? (
        // One change at a time: while one runs the other buttons wait, so none is dropped silently.
        <div className="row">
          {shown.id !== i.coverId ? (
            <Button variant="ghost" size="sm" pending={makeCover.pending} disabled={remove.pending} onClick={() => void makeCover.run(shown.id)}>
              Make this the cover
            </Button>
          ) : null}
          <Button variant="ghost" size="sm" pending={remove.pending} disabled={makeCover.pending} onClick={() => void askRemove(shown.id)}>
            Remove picture
          </Button>
        </div>
      ) : null}
    </div>
  );
}
