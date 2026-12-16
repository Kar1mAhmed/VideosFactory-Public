// What the start guide reads: the person's projects, styles and Claude tokens and, for the project
// it follows, how much is filled in, its channels and its videos. Each read is one another feature
// already makes and caches, so the guide and the pages it points at share one copy.
import { useMemo } from "react";
import type { VideoWithPublishState } from "../../../../shared/contracts/media";
import type { ProjectListItem, ProjectSetupItem } from "../../../../shared/contracts/projects";
import { useQuery } from "../../lib/query";
import type { QueryLike } from "../../ui";
import { useAuth } from "../auth";
import { listVideos, videosKey } from "../media";
import { PROJECTS_KEY, getProject, listProjects, projectKey } from "../projects";
import { accountsKey, listSocialAccounts } from "../publishing";
import { CLAUDE_KEY, getClaudeConnection } from "../settings";
import { STYLES_KEY, listStyles } from "../styles";
import { guideProgress, type GuideFacts, type GuideProgress } from "./guide-steps";

export interface Guide {
  facts: GuideFacts;
  progress: GuideProgress;
  /** The projects the person owns, last changed first. */
  projects: ProjectListItem[];
  /** The project the guide follows: the one asked for, else the last changed. */
  project: ProjectListItem | null;
  /** What is still empty on that project. */
  missing: ProjectSetupItem[];
  /** The newest video still to approve, and the newest approved one not out yet. */
  toReview: VideoWithPublishState | null;
  toSend: VideoWithPublishState | null;
}

const isSent = (v: VideoWithPublishState) => v.platforms.some((p) => p.state === "posted" || p.state === "posting" || p.state === "scheduled");
const isApproved = (v: VideoWithPublishState) => v.status === "approved" || v.status === "published";
const newestFirst = (a: { updatedAt: string }, b: { updatedAt: string }) => b.updatedAt.localeCompare(a.updatedAt);

/** The guide for the project `wanted` names (an id or slug; empty for the last changed), as a query for QueryState. */
export function useGuide(wanted = ""): QueryLike<Guide> {
  const { user } = useAuth();
  const claudeOn = user.kind !== "creator" || user.claudeAccess;

  const projects = useQuery(PROJECTS_KEY, listProjects);
  const styles = useQuery(STYLES_KEY, listStyles);
  const claude = useQuery(claudeOn ? CLAUDE_KEY : null, getClaudeConnection);

  const mine = useMemo(() => (projects.data ?? []).filter((p) => p.ownerId === user.id).sort(newestFirst), [projects.data, user.id]);
  const project = mine.find((p) => p.id === wanted || p.slug === wanted) ?? mine[0] ?? null;
  const id = project?.id ?? "";

  const detail = useQuery(id ? projectKey(id) : null, () => getProject(id));
  const accounts = useQuery(id ? accountsKey(id) : null, () => listSocialAccounts(id));
  const videos = useQuery(id ? videosKey(id) : null, () => listVideos(id));

  const ready = Boolean(projects.data && styles.data && (!claudeOn || claude.data) && (!id || (detail.data && accounts.data && videos.data)));

  const guide = useMemo((): Guide | undefined => {
    if (!ready) return undefined;
    const list = [...(videos.data?.videos ?? [])].sort(newestFirst);
    const setup = detail.data?.setup ?? null;
    const facts: GuideFacts = {
      claudeAccess: claudeOn,
      tokens: claude.data?.tokens.length ?? 0,
      ownStyles: (styles.data ?? []).filter((s) => s.ownerId === user.id).length,
      project: project ? { styleId: project.styleId } : null,
      setup: setup ? { done: setup.done, total: setup.total } : null,
      channels: (accounts.data?.accounts ?? []).filter((a) => a.status === "connected").length,
      videos: list.length,
      approved: list.filter(isApproved).length,
      sent: list.filter(isSent).length,
    };
    return {
      facts,
      progress: guideProgress(facts),
      projects: mine,
      project,
      missing: setup?.items.filter((i) => !i.done) ?? [],
      toReview: list.find((v) => !isApproved(v)) ?? null,
      toSend: list.find((v) => isApproved(v) && !isSent(v)) ?? null,
    };
  }, [ready, videos.data, detail.data, claudeOn, claude.data, styles.data, user.id, project, accounts.data, mine]);

  return {
    data: guide,
    error: projects.error ?? styles.error ?? claude.error ?? detail.error ?? accounts.error ?? videos.error,
    reload: async () => {
      await Promise.all([projects, styles, claude, detail, accounts, videos].map((q) => q.reload()));
    },
  };
}
