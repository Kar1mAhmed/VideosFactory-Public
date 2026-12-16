// The row of steps at the top of the start guide: a numbered mark per step on a track that fills as
// steps are done, a tick on the done ones, the open step marked as the current one. Any step can be
// opened, in any order. Narrow columns keep the marks and show only the open step's name.
import { Icon, Pressable } from "../../../ui";
import type { GuideStep, GuideStepId } from "../guide-steps";
import { STATE_WORDS, STEP_WORDS } from "../labels";

export interface GuideStepperProps {
  steps: GuideStep[];
  open: GuideStepId | null;
  onOpen: (id: GuideStepId) => void;
}

export function GuideStepper({ steps, open, onOpen }: GuideStepperProps) {
  // The track fills from the first mark to the first step not done in a row.
  const leading = steps.findIndex((s) => s.state !== "done");
  const reach = leading === -1 ? 1 : leading / Math.max(1, steps.length - 1);
  return (
    <nav className="guide-stepper" aria-label="Steps">
      <span className="guide-track" aria-hidden="true">
        <span className="guide-track-fill" style={{ "--w": `${reach * 100}%` }} />
      </span>
      <ol className="guide-steps">
        {steps.map((s, i) => {
          const words = STEP_WORDS[s.id];
          return (
            <li key={s.id} className={`guide-step s-${s.state}`}>
              <Pressable className="guide-step-btn" aria-current={open === s.id ? "step" : undefined} onClick={() => onOpen(s.id)}>
                <span className="guide-step-mark" aria-hidden="true">
                  {s.state === "done" ? <Icon name="check" size={16} strokeWidth={3} /> : i + 1}
                </span>
                <span className="guide-step-name">{words.title}</span>
                <span className="sr">, {STATE_WORDS[s.state]}</span>
              </Pressable>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
