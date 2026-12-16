// The platform checks of a video (the gate): one collapsible row per platform with its verdict.
// Rows needing a person (failed, or warnings nobody accepted) sort first; every row starts closed.
import type { CheckView } from "../../../../../shared/contracts/publishing";
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import { setQueryData } from "../../../lib/query";
import { useAction } from "../../../lib/hooks";
import { Button, Disclosure, QueryState, SkeletonRows, StatusChip } from "../../../ui";
import { checksKey, rerunChecks } from "../api";
import { useAcknowledgeCheck, useChecks } from "../hooks";
import { PLATFORM_LABELS, VERDICT_LABEL } from "../labels";
import { CheckDetails } from "./CheckDetails";

export interface PlatformChecksProps {
  video: Pick<VideoWithPublishState, "id">;
  /** Called after warnings are accepted (the caller may refresh what depends on the checks). */
  onWorse?: () => void;
}

/** A check needs a person when it fails, or warns and nobody accepted the warnings yet. */
const needsPerson = (c: CheckView) => c.verdict === "fail" || (c.verdict === "warn" && !c.acknowledgedBy);
const rank = (c: CheckView) => (c.verdict === "fail" ? 0 : needsPerson(c) ? 1 : c.verdict === "warn" ? 2 : 3);

export function PlatformChecks({ video, onWorse }: PlatformChecksProps) {
  const checks = useChecks(video.id);
  const ack = useAcknowledgeCheck(video.id, onWorse);
  const rerun = useAction(() => rerunChecks(video.id), { success: "Checks run again", onSuccess: (list) => setQueryData(checksKey(video.id), list) });

  return (
    <QueryState query={checks} skeleton={<SkeletonRows rows={4} />}>
      {(data) => {
        const list = [...data].sort((a, b) => rank(a) - rank(b) || a.platform.localeCompare(b.platform));
        const needing = list.filter(needsPerson).length;
        const ready = list.length - needing;
        return (
          <div className="pchecks">
            <div className="pchecks-head">
              <span className="small muted">
                {needing ? (
                  <strong className="pneed">
                    {needing} need{needing === 1 ? "s" : ""} attention
                  </strong>
                ) : null}
                {needing && ready ? " · " : null}
                {ready ? `${ready} ready` : null}
                {!list.length ? "No checks yet." : null}
              </span>
              <Button variant="soft" size="sm" pending={rerun.pending} onClick={() => void rerun.run()}>
                Run checks again
              </Button>
            </div>
            <div className="prows">
              {list.map((c) => {
                const acked = c.verdict === "warn" && !!c.acknowledgedBy;
                const problems = c.findings.filter((f) => f.level !== "info").length;
                return (
                  <Disclosure
                    variant="row"
                    key={c.platform}
                    className={`prow v-${c.verdict}${acked ? " acked" : ""}`}
                    summary={
                      <>
                        <span className="pdot" aria-hidden="true" />
                        <strong>{PLATFORM_LABELS[c.platform]}</strong>
                        <span className="small muted pmeta">
                          {acked
                            ? `Accepted by ${c.acknowledgedBy}`
                            : c.verdict === "pass"
                              ? "No problems"
                              : `${problems} ${problems === 1 ? "issue" : "issues"}`}
                        </span>
                        <StatusChip variant="chip" tone={c.verdict === "pass" || acked ? "ok" : c.verdict === "warn" ? "warn" : "danger"}>
                          {acked ? "Accepted" : VERDICT_LABEL[c.verdict]}
                        </StatusChip>
                      </>
                    }
                  >
                    <CheckDetails check={c} showPass pending={ack.pending} onAcknowledge={(p) => void ack.run(p)} />
                  </Disclosure>
                );
              })}
            </div>
          </div>
        );
      }}
    </QueryState>
  );
}
