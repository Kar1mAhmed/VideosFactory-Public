// The box at the top of the open list: type a title and press Enter to add a task at once (Medium,
// for the person picked in the filter). Details, priority and person can be set later.
import { useRef, useState, type FormEvent } from "react";
import { TASK_TITLE_MAX } from "../../../../../shared/contracts/tasks";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Button, Input } from "../../../ui";
import { TASKS_KEY, createTask } from "../api";

export function QuickAdd({ assigneeId, assigneeName }: { assigneeId: string | null; assigneeName: string | null }) {
  const [title, setTitle] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const add = useAction(() => createTask({ title, assigneeId }), {
    success: "Task added",
    onSuccess: () => {
      setTitle("");
      input.current?.focus();
      void invalidate(TASKS_KEY);
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (title.trim() && !add.pending) void add.run();
  };
  return (
    <form className="task-quick" onSubmit={submit}>
      <Input
        ref={input}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={assigneeName ? `Add a task for ${assigneeName}, then press Enter` : "Add a task, then press Enter"}
        aria-label="New task title"
        maxLength={TASK_TITLE_MAX}
      />
      <Button type="submit" variant="ghost" disabled={!title.trim()} pending={add.pending}>
        Add
      </Button>
    </form>
  );
}
