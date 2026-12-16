// What a step of the start guide offers beyond its words: the page to go to, the ready prompt to
// paste into Claude (with the project's ID already in it), and how far the project's setup is. A
// step that needs an earlier one says so and opens it.
import type { ReactNode } from "react";
import { setupPrompt, videoPrompt } from "../../../../../shared/domain/prompts";
import { Button, LinkButton, Meter, PromptBox } from "../../../ui";
import type { GuideStepId, GuideStepState } from "../guide-steps";
import type { Guide } from "../hooks";
import { STEP_WORDS } from "../labels";

export interface StepActionsProps {
  id: GuideStepId;
  state: GuideStepState;
  guide: Guide;
  onOpen: (id: GuideStepId) => void;
}

/** "First, create your project." with the way back to that step. */
function Needs({ step, onOpen, children }: { step: GuideStepId; onOpen: (id: GuideStepId) => void; children: ReactNode }) {
  return (
    <div className="guide-needs">
      <p className="small">{children}</p>
      <Button variant="ghost" size="sm" onClick={() => onOpen(step)}>
        Go to {STEP_WORDS[step].title.toLowerCase()}
      </Button>
    </div>
  );
}

export function StepActions({ id, state, guide, onOpen }: StepActionsProps) {
  const { project, facts, toReview, toSend } = guide;
  const main = state === "current" ? "primary" : "ghost";
  const paste = "Paste it into your Claude session. This guide moves on by itself when the work shows up here.";

  if (state === "blocked") return null;
  if (id === "claude")
    return (
      <div className="guide-actions">
        <LinkButton variant={main} to="/claude">
          Open the Claude page
        </LinkButton>
      </div>
    );
  if (id === "style")
    return (
      <div className="guide-actions">
        <LinkButton variant={main} to="/styles">
          Browse styles
        </LinkButton>
      </div>
    );
  if (id === "project")
    return (
      <div className="guide-actions">
        <LinkButton variant={project ? "ghost" : main} to="/projects/new">
          New project
        </LinkButton>
        {project ? (
          <LinkButton variant="ghost" to={`/projects/${project.id}`}>
            Open {project.name}
          </LinkButton>
        ) : null}
      </div>
    );

  if (!project)
    return (
      <Needs step="project" onOpen={onOpen}>
        First, create your project.
      </Needs>
    );

  if (id === "setup") {
    const setup = facts.setup ?? { done: 0, total: 0 };
    return (
      <div className="stack">
        <div className="guide-meter">
          <span className="small">
            <strong>
              {setup.done} of {setup.total} filled
            </strong>
            {guide.missing.length ? ` · Still empty: ${guide.missing.map((i) => i.label.toLowerCase()).join(", ")}.` : null}
          </span>
          <Meter
            value={setup.done / Math.max(1, setup.total)}
            label="Project setup"
            valueText={`${setup.done} of ${setup.total} filled`}
            tone={state === "done" ? "ok" : "ink"}
          />
        </div>
        {facts.claudeAccess ? (
          <PromptBox prompt={setupPrompt(project.slug)}>{paste}</PromptBox>
        ) : (
          <p className="small muted">
            Until Claude is on for you, fill it in yourself on your project&apos;s tabs: Instructions, Voice, Branding and Settings.
          </p>
        )}
        <div className="guide-actions">
          <LinkButton variant="ghost" to={`/projects/${project.id}`}>
            Open {project.name}
          </LinkButton>
        </div>
      </div>
    );
  }
  if (id === "channels")
    return (
      <div className="guide-actions">
        <LinkButton variant={main} to={`/projects/${project.id}/distribution`}>
          Connect channels
        </LinkButton>
      </div>
    );
  if (id === "video")
    return (
      <div className="stack">
        <PromptBox prompt={videoPrompt(project.slug, project.name)}>{paste}</PromptBox>
        <div className="guide-actions">
          <LinkButton variant="ghost" to={`/projects/${project.id}/videos`}>
            Open {project.name}&apos;s videos
          </LinkButton>
        </div>
      </div>
    );

  if (!facts.videos)
    return (
      <Needs step="video" onOpen={onOpen}>
        First, make a video with Claude.
      </Needs>
    );
  if (id === "review")
    return (
      <div className="guide-actions">
        {toReview ? (
          <LinkButton variant={main} to={`/videos?video=${toReview.id}`}>
            Watch {toReview.title || "your video"}
          </LinkButton>
        ) : (
          <LinkButton variant="ghost" to="/videos">
            Open Videos
          </LinkButton>
        )}
      </div>
    );

  if (!facts.approved)
    return (
      <Needs step="review" onOpen={onOpen}>
        First, approve a video.
      </Needs>
    );
  return (
    <div className="guide-actions">
      {toSend ? (
        <LinkButton variant={main} to={`/videos?video=${toSend.id}`}>
          Send {toSend.title || "your video"}
        </LinkButton>
      ) : (
        <LinkButton variant="ghost" to="/videos">
          Open Videos
        </LinkButton>
      )}
    </div>
  );
}
