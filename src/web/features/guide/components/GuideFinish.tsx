// What the start guide shows once every step is done: Cue cheering, and the way to the next video
// (the same ready prompt, which Claude can run as often as wanted).
import { useId } from "react";
import { videoPrompt } from "../../../../../shared/domain/prompts";
import { LinkButton, PromptBox } from "../../../ui";
import type { Guide } from "../hooks";
import { GuideCharacter } from "./GuideCharacter";

export interface GuideFinishProps {
  guide: Guide;
}

export function GuideFinish({ guide }: GuideFinishProps) {
  const headingId = useId();
  const { project } = guide;
  return (
    <section className="guide-panel s-done" aria-labelledby={headingId}>
      <div className="guide-stage bg-mint">
        <GuideCharacter mood="cheer" />
      </div>
      <div className="guide-talk">
        <p className="guide-kicker small">All 8 steps done</p>
        <h2 className="h2" id={headingId}>
          You did it!
        </h2>
        <p className="guide-bubble">From an empty page to a posted video. Now make it a habit: the next video is one prompt away.</p>
        {project ? (
          <PromptBox prompt={videoPrompt(project.slug, project.name)}>Paste it into your Claude session whenever you want a new video.</PromptBox>
        ) : null}
        <div className="guide-actions">
          <LinkButton to="/videos">Open Videos</LinkButton>
          <LinkButton variant="ghost" to="/projects">
            Your projects
          </LinkButton>
        </div>
        <p className="guide-tip small">
          <strong>Tip</strong> Want a channel in another language or style? Create another project and follow these steps again.
        </p>
      </div>
    </section>
  );
}
