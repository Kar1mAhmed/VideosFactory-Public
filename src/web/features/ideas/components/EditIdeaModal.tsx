// Edit an idea's title, link, description, tags and what it became.
import { useId, useState, type FormEvent } from "react";
import type { IdeaView } from "../../../../../shared/contracts/ideas";
import { useAction } from "../../../lib/hooks";
import { Button, Field, Input, Modal, TagsInput, Textarea } from "../../../ui";
import { updateIdea } from "../api";
import { storeIdea } from "../hooks";

export interface EditIdeaModalProps {
  idea: IdeaView;
  onClose: () => void;
}

export function EditIdeaModal({ idea, onClose }: EditIdeaModalProps) {
  const [title, setTitle] = useState(idea.title);
  const [url, setUrl] = useState(idea.url);
  const [description, setDescription] = useState(idea.description);
  const [tags, setTags] = useState(idea.tags);
  const [result, setResult] = useState(idea.result);
  const save = useAction(() => updateIdea(idea.number, { title, url, description, tags, result }), {
    success: "Idea saved",
    onSuccess: (d) => {
      storeIdea(d);
      onClose();
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void save.run();
  };

  const formId = useId();
  return (
    <Modal
      title={`Edit idea #${idea.number}`}
      size="lg"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} pending={save.pending} pendingLabel="Saving…">
            Save
          </Button>
        </>
      }
    >
      <form id={formId} className="stack" onSubmit={submit}>
        <div className="form-grid">
          <Field label="Title" className="wide">
            <Input required value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Link to the reel" className="wide">
            <Input type="url" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
          </Field>
          <Field label="What is good about it" className="wide">
            <Textarea rows={6} value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <Field label="Tags" className="wide">
            <TagsInput value={tags} onChange={setTags} placeholder="Type a tag and press Enter" />
          </Field>
          <Field label="What it became" help="A style, a project, a video or a link." className="wide">
            <Input value={result} onChange={(e) => setResult(e.target.value)} />
          </Field>
        </div>
      </form>
    </Modal>
  );
}
