// Start here: the guide that takes a creator from an empty account to a first posted video, with
// Cue as the teacher. Eight steps, each ticked off by itself from what the person already has
// (guide-steps.ts); any step can be opened. The open step (?step=) and the project the guide
// follows (?project=, when there is more than one) live in the URL.
import { useUrlFields } from "../../../lib/hooks";
import { Meter, PageHead, QueryState, Select, Skeleton, SkeletonText } from "../../../ui";
import { GuideFinish } from "../components/GuideFinish";
import { GuideStepPanel } from "../components/GuideStepPanel";
import { GuideStepper } from "../components/GuideStepper";
import { stepFromUrl } from "../guide-steps";
import { useGuide } from "../hooks";

function GuideSkeleton() {
  return (
    <div className="stack">
      <Skeleton height={56} />
      <div className="guide-panel">
        <Skeleton height={220} />
        <SkeletonText lines={6} />
      </div>
    </div>
  );
}

export function StartPage() {
  const [url, setUrl] = useUrlFields({ step: "", project: "" });
  const guide = useGuide(url.project);

  return (
    <div className="page guide">
      <PageHead title="Start here" lead="From an empty page to your first posted video, one step at a time. Cue shows you the way.">
        {guide.data && guide.data.projects.length > 1 ? (
          <Select
            size="sm"
            aria-label="Project the guide follows"
            value={guide.data.project?.id ?? ""}
            onChange={(e) => setUrl({ project: e.target.value })}
            options={guide.data.projects.map((p) => ({ value: p.id, label: p.name }))}
          />
        ) : null}
      </PageHead>
      <QueryState query={guide} skeleton={<GuideSkeleton />}>
        {(g) => {
          const { progress } = g;
          const firstBlocked = progress.steps.find((s) => s.state === "blocked")?.id ?? null;
          const open = stepFromUrl(url.step) ?? progress.current ?? (progress.finished ? null : firstBlocked);
          const state = progress.steps.find((s) => s.id === open)?.state;
          return (
            <div className="stack">
              <div className="guide-progress">
                <strong className="small">
                  {progress.done} of {progress.total} steps done
                </strong>
                <Meter
                  value={progress.done / progress.total}
                  label="Start guide"
                  valueText={`${progress.done} of ${progress.total} steps done`}
                  tone={progress.finished ? "ok" : "ink"}
                />
              </div>
              <GuideStepper steps={progress.steps} open={open} onOpen={(id) => setUrl({ step: id })} />
              {open && state ? (
                <GuideStepPanel key={open} id={open} state={state} guide={g} onOpen={(id) => setUrl({ step: id })} />
              ) : (
                <GuideFinish guide={g} />
              )}
            </div>
          );
        }}
      </QueryState>
    </div>
  );
}
