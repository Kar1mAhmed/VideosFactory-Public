// Add an idea: the link, a title, what is good about it, tags and a few screenshots. Pictures upload
// one by one with a progress line, then the idea is saved with them.
import { useId, useState, type FormEvent } from "react";
import type { IdeaImageInput } from "../../../../../shared/contracts/ideas";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Button, Field, Input, Modal, TagsInput, Textarea } from "../../../ui";
import { IDEAS_KEY, createIdea, uploadIdeaPicture } from "../api";
import { storeIdea } from "../hooks";
import { PicturePicker } from "./PicturePicker";

export interface AddIdeaModalProps {
  onClose: () => void;
  onAdded: (number: number) => void;
}

export function AddIdeaModal({ onClose, onAdded }: AddIdeaModalProps) {
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [cover, setCover] = useState(0);
  const [progress, setProgress] = useState("");
  // A title of only spaces is no title.
  const ready = Boolean(title.trim());

  const add = useAction(
    async () => {
      const images: IdeaImageInput[] = [];
      try {
        for (const [k, file] of files.entries()) {
          setProgress(`Uploading picture ${k + 1} of ${files.length}`);
          images.push({ ...(await uploadIdeaPicture(file)), cover: k === cover });
        }
        setProgress("Saving");
        return await createIdea({ title, url, description, tags, images });
      } finally {
        setProgress("");
      }
    },
    {
      success: (d) => `Added idea #${d.idea.number}`,
      onSuccess: (d) => {
        storeIdea(d);
        void invalidate(IDEAS_KEY);
        onAdded(d.idea.number);
      },
    },
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (ready) void add.run();
  };

  const formId = useId();
  return (
    <Modal
      title="Add an idea"
      size="lg"
      onClose={onClose}
      footer={
        <>
          <span className="small muted modal-foot-start" role="status">
            {progress}
          </span>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} disabled={!ready} pending={add.pending}>
            Add idea
          </Button>
        </>
      }
    >
      <form id={formId} className="stack" onSubmit={submit}>
        <div className="form-grid">
          <Field label="Link to the reel" help="YouTube links get their thumbnail as the cover by themselves." className="wide">
            <Input type="url" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
          </Field>
          <Field label="Title" className="wide">
            <Input required placeholder="e.g. Clay-animation money facts" value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field
            label="What is good about it"
            help="The look, the motion, the format, the hook, the sound. Whoever takes it starts from this."
            className="wide"
          >
            <Textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <Field label="Tags" className="wide">
            <TagsInput value={tags} onChange={setTags} placeholder="e.g. 3d, horror, facts; press Enter" />
          </Field>
          <PicturePicker
            files={files}
            cover={cover}
            onFiles={(picked) => {
              setFiles(picked);
              setCover(0);
            }}
            onCover={setCover}
          />
        </div>
      </form>
    </Modal>
  );
}
