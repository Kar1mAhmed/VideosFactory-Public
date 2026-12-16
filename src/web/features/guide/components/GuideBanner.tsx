// The start guide's card on a creator's Projects page: Cue, how many steps are done, the next one,
// and the way into the guide. Shows nothing while it loads and once every step is done.
import { LinkButton, Meter } from "../../../ui";
import { useGuide } from "../hooks";
import { STEP_WORDS } from "../labels";
import { GuideCharacter } from "./GuideCharacter";

export function GuideBanner() {
  const guide = useGuide().data;
  if (!guide || guide.progress.finished) return null;
  const { done, total, current } = guide.progress;
  const next = current ? STEP_WORDS[current] : null;
  return (
    <aside className="guide-banner" aria-label="Start here" data-theme="light">
      <GuideCharacter mood={next ? next.mood : "wait"} size="sm" />
      <div className="guide-banner-text">
        <strong>{done ? `Nice work: ${done} of ${total} steps done` : "New here? Cue shows you how to make and post your first video."}</strong>
        <Meter value={done / total} label="Start guide" valueText={`${done} of ${total} steps done`} className="guide-banner-meter" />
        <span className="small guide-banner-next">{next ? `Next: ${next.title}` : "Waiting for Claude to be turned on for you."}</span>
      </div>
      <LinkButton to={current ? `/start?step=${current}` : "/start"}>{done ? "Continue" : "Start here"}</LinkButton>
    </aside>
  );
}
