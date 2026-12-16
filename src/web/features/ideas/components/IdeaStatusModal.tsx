// The one question a status change needs: what it became (done), why not (drop), or a note for the
// thread (take over).
import { useId, useState, type FormEvent } from "react";
import type { IdeaStatusInput, IdeaView } from "../../../../../shared/contracts/ideas";
import { Button, Field, Input, Modal } from "../../../ui";

export type StatusAsk = "done" | "drop" | "takeover";

export interface IdeaStatusModalProps {
  ask: StatusAsk;
  idea: IdeaView;
  /** The change is being sent: the button shows it and further clicks wait. */
  pending: boolean;
  onClose: () => void;
  onSend: (input: IdeaStatusInput) => void | Promise<void>;
}

export function IdeaStatusModal({ ask, idea, pending, onClose, onSend }: IdeaStatusModalProps) {
  const [value, setValue] = useState(ask === "done" ? idea.result : "");
  const words = {
    done: {
      title: "Mark done",
      label: "What did it become?",
      help: "A style, a project, a video or a link, so others can find it. Optional.",
      button: "Mark done",
    },
    drop: { title: "Drop this idea", label: "Why not make it?", help: "One line, so nobody adds it again.", button: "Drop" },
    takeover: {
      title: "Take over",
      label: "Note for the thread",
      help: `${idea.assigneeName ?? "Someone"} is working on it. Say why you take it over.`,
      button: "Take over",
    },
  }[ask];
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (pending) return;
    if (ask === "done") void onSend({ action: "done", result: value });
    else if (ask === "drop") void onSend({ action: "drop", reason: value });
    else void onSend({ action: "claim", takeOver: true, note: value });
  };
  const formId = useId();
  return (
    <Modal
      title={words.title}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} variant={ask === "drop" ? "danger-solid" : "primary"} pending={pending}>
            {words.button}
          </Button>
        </>
      }
    >
      <form id={formId} className="stack" onSubmit={submit}>
        <Field label={words.label} help={words.help}>
          <Input required={ask === "drop"} value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
        </Field>
      </form>
    </Modal>
  );
}
