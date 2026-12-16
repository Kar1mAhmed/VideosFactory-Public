// One step of the start guide, taught by Cue: Cue on its sun tile in the pose of the step, what it
// says (the step, that it is done, or that it waits for Claude), the how-to, the page or prompt the
// step needs, a tip, and Back and Next to read the steps in order.
import { useId } from "react";
import { Button, Icon } from "../../../ui";
import { GUIDE_STEPS, type GuideStepId, type GuideStepState } from "../guide-steps";
import type { Guide } from "../hooks";
import { BLOCKED_SAY, STATE_WORDS, STEP_WORDS } from "../labels";
import { GuideCharacter } from "./GuideCharacter";
import { StepActions } from "./StepActions";

export interface GuideStepPanelProps {
  id: GuideStepId;
  state: GuideStepState;
  guide: Guide;
  onOpen: (id: GuideStepId) => void;
}

export function GuideStepPanel({ id, state, guide, onOpen }: GuideStepPanelProps) {
  const headingId = useId();
  const words = STEP_WORDS[id];
  const index = GUIDE_STEPS.indexOf(id);
  const prev = GUIDE_STEPS[index - 1];
  const next = GUIDE_STEPS[index + 1];
  const mood = state === "blocked" ? "wait" : state === "done" ? "cheer" : words.mood;
  const say = state === "blocked" ? BLOCKED_SAY : state === "done" ? words.done(guide.facts) : words.say;

  return (
    <section className={`guide-panel s-${state}`} aria-labelledby={headingId}>
      <div className={`guide-stage bg-${state === "blocked" ? "soft" : words.tile}`}>
        <GuideCharacter mood={mood} icon={words.icon} />
      </div>
      <div className="guide-talk">
        <p className="guide-kicker small">
          Step {index + 1} of {GUIDE_STEPS.length} · {STATE_WORDS[state]}
        </p>
        <h2 className="h2" id={headingId}>
          {words.title}
        </h2>
        {/* What Cue says, as a speech bubble pointing at it; read out when it changes. */}
        <p className="guide-bubble" aria-live="polite">
          {state === "done" ? <Icon name="check" size={16} strokeWidth={3} className="guide-bubble-check" /> : null}
          {say}
        </p>
        {/* A step that waits for Claude has nothing to do yet: no how-to. */}
        {state === "blocked" ? null : (
          <ol className="guide-how">
            {words.how.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
        )}
        <StepActions id={id} state={state} guide={guide} onOpen={onOpen} />
        <p className="guide-tip small">
          <strong>Tip</strong> {words.tip}
        </p>
        <div className="guide-nav">
          {prev ? (
            <Button variant="soft" size="sm" aria-label={`Back: ${STEP_WORDS[prev].title}`} onClick={() => onOpen(prev)}>
              <Icon name="back" size={16} /> {STEP_WORDS[prev].title}
            </Button>
          ) : (
            <span />
          )}
          {next ? (
            <Button variant="soft" size="sm" aria-label={`Next: ${STEP_WORDS[next].title}`} onClick={() => onOpen(next)}>
              {STEP_WORDS[next].title} <Icon name="chevronRight" size={16} />
            </Button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
