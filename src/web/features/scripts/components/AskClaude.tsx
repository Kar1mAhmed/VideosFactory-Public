// "Ask Claude" on the Scripts tab: ready prompts for writing scripts, applying comments, producing
// approved scripts, a full run without review, or everything waiting. Writing and full runs are
// also saved as requests, so any connected Claude session sees them.
import { useState } from "react";
import { Link } from "react-router-dom";
import type { ProjectView } from "../../../../../shared/contracts/projects";
import { scriptPrompt, type ScriptJob } from "../../../../../shared/domain/prompts";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Button, Field, Input, Modal, PromptBox, Tabs, Textarea, useToast } from "../../../ui";
import { createScriptRequest, scriptsKey } from "../api";

const JOBS: { id: ScriptJob; label: string; lead: string }[] = [
  { id: "write", label: "Write scripts", lead: "Claude writes new scripts and puts them here. Nothing is recorded." },
  { id: "feedback", label: "Apply my comments", lead: "Claude revises every script you commented on, and turns notes about all scripts into project rules." },
  { id: "produce", label: "Produce approved", lead: "Claude makes the voiceover and the video for every approved script." },
  {
    id: "full",
    label: "Full run, no review",
    lead: "Claude writes the scripts and goes straight on to voiceovers and videos without asking you. The videos still arrive in review.",
  },
  { id: "queue", label: "Everything waiting", lead: "One prompt that has Claude do whatever this page is waiting on: requests, comments, revisions." },
];
const COUNTS = [1, 3, 5, 10];

export interface AskClaudeProps {
  project: Pick<ProjectView, "id" | "slug" | "name">;
  openFeedback: number;
  approved: number;
  /** The project waits for a person's approval of each script (setting requireScriptApproval). */
  requireApproval?: boolean;
  /** The open job, or null when the dialog is closed. */
  job: ScriptJob | null;
  onJob: (job: ScriptJob | null) => void;
}

/** What happens to the scripts Claude writes, by the project's setting. */
export const writeOutcome = (requireApproval: boolean) =>
  requireApproval
    ? "They wait here for your review before any voice or video is made."
    : "They arrive approved and ready to produce: this project does not wait for approval (Settings tab).";

export function AskClaude({ project, openFeedback, approved, requireApproval = false, job, onJob }: AskClaudeProps) {
  const toast = useToast();
  const [count, setCount] = useState(5);
  const [brief, setBrief] = useState("");
  const [queued, setQueued] = useState<ScriptJob | null>(null);
  const current = JOBS.find((j) => j.id === job) ?? JOBS[0];
  const needsRequest = current.id === "write" || current.id === "full";
  const prompt = scriptPrompt(current.id, project.slug, project.name, { count, brief });

  const queue = useAction(() => createScriptRequest(project.id, { kind: current.id === "full" ? "full" : "write", count, brief }), {
    onSuccess: async () => {
      setQueued(current.id);
      void invalidate(scriptsKey(project.id));
      try {
        await navigator.clipboard.writeText(prompt);
        toast("Request saved and prompt copied. Paste it into Claude.");
      } catch {
        toast("Request saved. Copy the prompt below.");
      }
    },
  });
  const close = () => {
    onJob(null);
    setQueued(null);
  };

  return (
    <>
      <Button size="sm" onClick={() => onJob("write")}>
        Ask Claude
      </Button>
      {job ? (
        <Modal title="Ask Claude" size="lg" onClose={close}>
          <Tabs
            label="What Claude should do"
            size="sm"
            value={current.id}
            onChange={(id) => {
              onJob(id);
              setQueued(null);
            }}
            items={JOBS.map((j) => ({
              id: j.id,
              label: j.label,
              count: j.id === "feedback" && openFeedback ? openFeedback : j.id === "produce" && approved ? approved : null,
            }))}
          />
          <p className="prose">
            {current.lead}
            {current.id === "write" ? ` ${writeOutcome(requireApproval)}` : ""}
          </p>
          {current.id === "feedback" && !openFeedback ? (
            <p className="notice small" data-theme="light">
              No open comments right now. Comment on scripts first.
            </p>
          ) : null}
          {current.id === "produce" && !approved ? (
            <p className="notice small" data-theme="light">
              No approved scripts are waiting. {requireApproval ? "Approve some first." : "Ask Claude to write some first."}
            </p>
          ) : null}
          {needsRequest ? (
            <div className="form-grid">
              <fieldset className="field sc-count">
                <legend className="label">How many</legend>
                <div className="row">
                  {COUNTS.map((n) => (
                    <Button key={n} size="sm" variant={count === n ? "primary" : "ghost"} aria-pressed={count === n} onClick={() => setCount(n)}>
                      {n}
                    </Button>
                  ))}
                  <Input
                    size="sm"
                    className="sc-count-input"
                    type="number"
                    min={1}
                    max={30}
                    aria-label="Number"
                    value={count}
                    onChange={(e) => setCount(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
                  />
                </div>
              </fieldset>
              <Field label="Topics or angle" className="wide" help="Saved with the request, so any Claude session that opens this project sees it.">
                <Textarea
                  dir="auto"
                  className="sc-brief"
                  placeholder="Optional. e.g. Animals that live in the desert. Or leave it to Claude."
                  value={brief}
                  onChange={(e) => setBrief(e.target.value)}
                />
              </Field>
            </div>
          ) : null}
          <PromptBox
            prompt={prompt}
            action={
              needsRequest && queued !== current.id ? (
                <Button size="sm" pending={queue.pending} pendingLabel="Saving…" onClick={() => void queue.run()}>
                  Save request and copy prompt
                </Button>
              ) : undefined
            }
          >
            Paste it into a Claude session connected to this dashboard (set one up under <Link to="/claude">Claude</Link>). Then press Refresh here to see what
            arrived.
          </PromptBox>
        </Modal>
      ) : null}
    </>
  );
}
