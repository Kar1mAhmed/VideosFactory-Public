// Copies a project's own style into the library under a name, so other projects can pick it.
import { useId, useState, type FormEvent } from "react";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Button, Field, Input, Modal } from "../../../ui";
import { publishStyle, STYLES_KEY } from "../api";

export interface SaveToLibraryProps {
  styleId: string;
  /** The name the field starts with. */
  suggestedName: string;
}

export function SaveToLibrary({ styleId, suggestedName }: SaveToLibraryProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const publish = useAction(() => publishStyle(styleId, name.trim()), {
    success: () => `${name.trim()} added to the library`,
    onSuccess: () => {
      setOpen(false);
      void invalidate(STYLES_KEY);
    },
  });
  const formId = useId();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) void publish.run();
  };
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => {
          setName(suggestedName);
          setOpen(true);
        }}
      >
        Save to library
      </Button>
      {open ? (
        <Modal
          title="Save this style to the library"
          onClose={() => setOpen(false)}
          footer={
            <>
              <Button variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" form={formId} pending={publish.pending} pendingLabel="Saving…">
                Save to library
              </Button>
            </>
          }
        >
          <p>Other projects will be able to pick it. It is a copy: later edits in this project do not change the library version.</p>
          <form id={formId} className="form" onSubmit={submit}>
            <Field label="Name in the library" help="Unsaved edits are not included. Save the style first.">
              <Input required autoFocus value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
          </form>
        </Modal>
      ) : null}
    </>
  );
}
