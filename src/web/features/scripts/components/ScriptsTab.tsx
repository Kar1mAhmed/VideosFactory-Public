// The project's Scripts tab: read what Claude wrote, comment, approve or reject, and queue the next
// job for Claude. Built for going through a batch quickly: one column of full scripts, keyboard
// keys, decisions that show at once, and a script that changes status stays where it is until the
// filter changes. The filter is in the URL (?filter=).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ScriptStatus, ScriptView } from "../../../../../shared/contracts/scripts";
import type { ProjectView } from "../../../../../shared/contracts/projects";
import type { ScriptJob } from "../../../../../shared/domain/prompts";
import { errorMessage } from "../../../lib/http";
import { useAction, useUrlState } from "../../../lib/hooks";
import { Button, EmptyState, QueryState, SkeletonRows, useToast } from "../../../ui";
import { decideScript, useReviewKeys, useScriptsTab, type CardHandle } from "../hooks";
import { STATUS_LABEL, countScripts, isDecidable, isScriptFilter, type ScriptFilter } from "../labels";
import { AskClaude } from "./AskClaude";
import { GeneralNotes } from "./GeneralNotes";
import { RequestRow } from "./RequestRow";
import { ScriptCard } from "./ScriptCard";
import { ScriptFilters } from "./ScriptFilters";

export interface ScriptsTabProps {
  project: ProjectView;
  /** The number of scripts to review changed (the project page's tab count). */
  onChanged?: () => void;
}

const decidedToast = (s: ScriptView, status: ScriptStatus) =>
  status === "approved" ? `Approved "${s.title}"` : status === "rejected" ? `Rejected "${s.title}"` : `Moved back to ${STATUS_LABEL[status].toLowerCase()}`;

export function ScriptsTab({ project, onChanged }: ScriptsTabProps) {
  const toast = useToast();
  const requireApproval = project.settings.requireScriptApproval;
  const query = useScriptsTab(project.id);
  const data = query.data;
  const [filterParam, setFilter] = useUrlState("filter");
  const [kept, setKept] = useState<Set<string>>(new Set());
  const [focus, setFocus] = useState<string | null>(null);
  const [asking, setAsking] = useState<ScriptJob | null>(null);
  const cards = useRef(new Map<string, CardHandle>());
  const refresh = useAction(() => query.reload());

  const all = useMemo(() => data?.scripts ?? [], [data]);
  const counts = useMemo(() => countScripts(all), [all]);
  // Open on what needs the person: scripts to review, else everything. Chosen once (and kept in
  // the URL), so approving the last one does not switch the view under you.
  const filter: ScriptFilter | null = isScriptFilter(filterParam) ? filterParam : null;
  const active: ScriptFilter = filter ?? (counts.review ? "review" : "all");
  useEffect(() => {
    if (data && !filter) setFilter(counts.review ? "review" : "all");
  }, [data, filter, counts.review, setFilter]);

  const shown = useMemo(
    () => all.filter((s) => active === "all" || s.status === active || kept.has(s.id)).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [all, active, kept],
  );

  // The project page shows how many scripts wait for review: tell it when that changes.
  const lastReview = useRef<number | null>(null);
  useEffect(() => {
    if (!data) return;
    if (lastReview.current !== null && lastReview.current !== counts.review) onChanged?.();
    lastReview.current = counts.review;
  }, [data, counts.review, onChanged]);

  const pick = (f: ScriptFilter) => {
    setFilter(f);
    setKept(new Set());
  };

  const move = useCallback(
    (step: number) => {
      if (!shown.length) return;
      const i = shown.findIndex((s) => s.id === focus);
      const next = shown[Math.min(shown.length - 1, Math.max(0, i < 0 ? 0 : i + step))];
      setFocus(next.id);
      cards.current.get(next.id)?.el.scrollIntoView({ behavior: "smooth", block: "start" });
    },
    [shown, focus],
  );

  // The latest `move`, for after a decision is answered (the list and focus may have moved on).
  const moveRef = useRef(move);
  moveRef.current = move;

  // Shown at once and kept in view; the view moves on once the server took it (except when bringing
  // one back), so a refused decision leaves the focus on the script it was about.
  const decide = useCallback(
    async (s: ScriptView, status: ScriptStatus) => {
      setKept((k) => new Set(k).add(s.id));
      try {
        await decideScript(project.id, s, status);
        toast(decidedToast(s, status));
        if (status !== "review") moveRef.current(1);
      } catch (error) {
        toast(errorMessage(error, "Could not change it."), { tone: "danger" });
      }
    },
    [project.id, toast],
  );

  const registerCard = useCallback((id: string, handle: CardHandle | null) => {
    if (handle) cards.current.set(id, handle);
    else cards.current.delete(id);
  }, []);

  useReviewKeys({
    move,
    decide: (status) => {
      const s = shown.find((x) => x.id === focus);
      if (!s || !isDecidable(s.status)) return false;
      void decide(s, status);
      return true;
    },
    focused: () => (focus ? cards.current.get(focus) : undefined),
  });

  return (
    <div className="stack sc-tab">
      <div className="sc-intro">
        <p className="muted prose">
          {requireApproval
            ? "Claude writes the scripts; you read them here before anything is recorded. Comment on what is wrong, approve what is ready. Only approved scripts become voiceovers and videos."
            : "Claude writes the scripts and they arrive approved, ready for a voiceover and video. Read them here: comment on what is wrong, or reject one before it is made. To approve each script yourself first, turn on Wait for approval before videos in Settings."}
        </p>
        <div className="row">
          <Button variant="ghost" size="sm" pending={refresh.pending} onClick={() => void refresh.run()}>
            Refresh
          </Button>
          <AskClaude
            project={project}
            openFeedback={(data?.comments ?? []).filter((c) => c.status === "open").length}
            approved={counts.approved}
            requireApproval={requireApproval}
            job={asking}
            onJob={setAsking}
          />
        </div>
      </div>

      <QueryState query={query} skeleton={<SkeletonRows rows={4} />}>
        {(tab) => (
          <>
            {tab.requests.some((r) => r.status === "open") ? (
              <div className="sc-requests">
                {tab.requests
                  .filter((r) => r.status === "open")
                  .map((r) => (
                    <RequestRow key={r.id} request={r} project={project} />
                  ))}
              </div>
            ) : null}

            <GeneralNotes project={project} comments={tab.comments.filter((c) => !c.scriptId)} />

            {!all.length ? (
              <EmptyState title="No scripts yet" action={<Button onClick={() => setAsking("write")}>Ask Claude for scripts</Button>}>
                {requireApproval
                  ? "Ask Claude for a batch. They arrive here for you to read, comment on and approve before any voice or video is made."
                  : "Ask Claude for a batch. They arrive here approved and ready to produce; you can still comment on or reject any of them."}
              </EmptyState>
            ) : (
              <>
                <ScriptFilters value={active} counts={counts} onChange={pick} />
                {shown.length ? (
                  <div className="sc-list">
                    {shown.map((s, i) => (
                      <ScriptCard
                        key={s.id}
                        index={i + 1}
                        script={s}
                        comments={tab.comments.filter((c) => c.scriptId === s.id)}
                        target={project.settings.videoLengthSec}
                        focused={focus === s.id}
                        onFocus={() => setFocus(s.id)}
                        register={registerCard}
                        onDecide={(status) => void decide(s, status)}
                        onKeep={() => setKept((k) => new Set(k).add(s.id))}
                      />
                    ))}
                    <p className="small muted sc-list-end">
                      {active === "review" && counts.review === 0
                        ? "All caught up. Nothing left to review."
                        : `${shown.length} script${shown.length === 1 ? "" : "s"} shown.`}
                    </p>
                  </div>
                ) : (
                  <EmptyState
                    title={
                      active === "review" ? "Nothing waiting for your review" : `No ${active === "all" ? "" : `${STATUS_LABEL[active].toLowerCase()} `}scripts`
                    }
                    action={
                      <Button variant="ghost" size="sm" onClick={() => pick("all")}>
                        Show all scripts
                      </Button>
                    }
                  />
                )}
              </>
            )}
          </>
        )}
      </QueryState>
    </div>
  );
}
