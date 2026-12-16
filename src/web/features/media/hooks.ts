// Media state: the cached lists (refreshing themselves while a file uploads or a voice job runs),
// the filters kept in the URL, and changes to one video that show at once in every list holding it.
import { useCallback, useMemo } from "react";
import { PLATFORMS } from "../../../../shared/domain/platforms";
import type { VideoListResponse, VideoStatus, VideoWithPublishState, VideoWithStateResponse, VoiceoverView } from "../../../../shared/contracts/media";
import { matchesQuery } from "../../lib/format";
import { useRefreshWhile, useSessionUrlFlag, useUrlFields } from "../../lib/hooks";
import { getQueryData, setQueryData, useQuery } from "../../lib/query";
import { getVoiceover, listVideos, listVoiceovers, videoKey, videosKey, voiceoversKey } from "./api";
import { STATUS_ORDER, isUploading, postedWhere } from "./labels";

const POLL_MS = 5000;

/** The "where posted" filter's values: on:<platform> (live there) and off:<platform> (ready, not there). */
const WHERE_VALUES: string[] = PLATFORMS.flatMap((p) => [`on:${p}`, `off:${p}`]);

// ---------- videos ----------

/** A project's videos, or all of them. Looks again every 5 s while a file is still uploading. */
export function useVideos(projectId?: string) {
  const list = useQuery(videosKey(projectId), () => listVideos(projectId));
  useRefreshWhile(Boolean(list.data?.videos.some(isUploading)), list.reload, POLL_MS);
  return list;
}

export interface VideoFilters {
  q: string;
  status: "all" | VideoStatus;
  project: string;
  where: string;
  /** "1": only videos of projects the signed-in person owns (the Videos page's "Mine only"). */
  mine: string;
}

/**
 * The video filters in the URL. On the Videos page (`rememberMine`), "Mine only" once turned on
 * stays on every time the page opens until the tab is closed, as on the Projects page.
 */
export function useVideoFilters({ rememberMine = false }: { rememberMine?: boolean } = {}) {
  const [url, setUrl] = useUrlFields({ q: "", status: "all", project: "", where: "", mine: "", video: "", videoTab: "" });
  const status = (STATUS_ORDER as string[]).includes(url.status) ? (url.status as VideoStatus) : "all";
  // A where= the select does not offer (an old or hand-made link) filters nothing, as the select shows.
  const where = WHERE_VALUES.includes(url.where) ? url.where : "";
  const mine = url.mine === "1" ? "1" : "";
  const setOpenId = useCallback((video: string) => setUrl({ video, videoTab: "" }), [setUrl]);
  const setMine = useCallback((on: boolean) => setUrl({ mine: on ? "1" : "" }), [setUrl]);
  useSessionUrlFlag(rememberMine ? "videos-mine" : null, mine === "1", setMine);
  return {
    filters: { q: url.q, status, project: url.project, where, mine } satisfies VideoFilters,
    openId: url.video,
    // Opening or closing a video also forgets the tab the last one was on.
    setOpenId,
    set: (patch: Partial<Record<keyof VideoFilters, string>>) => setUrl(patch),
    clear: () => setUrl({ q: "", status: "all", project: "", where: "", mine: "" }),
  };
}

/**
 * Filters a list. `myProjects` is the set of project ids the person owns; while it is null (not
 * loaded, or inside one project) "Mine only" filters nothing.
 */
function filterVideos(all: VideoWithPublishState[], f: VideoFilters, myProjects: ReadonlySet<string> | null): VideoWithPublishState[] {
  return all.filter(
    (v) =>
      (f.status === "all" || v.status === f.status) &&
      (!f.project || v.projectId === f.project) &&
      (f.mine !== "1" || !myProjects || myProjects.has(v.projectId)) &&
      postedWhere(v, f.where) &&
      matchesQuery(`${v.title} ${v.description} ${v.projectName} ${v.script}`, f.q),
  );
}

export function useFilteredVideos(
  all: VideoWithPublishState[] | undefined,
  { q, status, project, where, mine }: VideoFilters,
  myProjects: ReadonlySet<string> | null = null,
) {
  return useMemo(() => filterVideos(all ?? [], { q, status, project, where, mine }, myProjects), [all, q, status, project, where, mine, myProjects]);
}

/** Projects that appear in a list, by name: [id, name]. */
export const projectsOf = (items: { projectId: string; projectName: string }[]) =>
  [...new Map(items.map((i) => [i.projectId, i.projectName])).entries()].sort((a, b) => a[1].localeCompare(b[1]));

/**
 * Writes a change to one video into every cache that holds it (the video, the full list and its
 * project's list) and returns how to undo it.
 */
export function patchCachedVideo(video: VideoWithPublishState, patch: Partial<VideoWithPublishState>): () => void {
  const undo: (() => void)[] = [];
  for (const key of new Set([videosKey(), videosKey(video.projectId)])) {
    const old = getQueryData<VideoListResponse>(key);
    if (!old) continue;
    setQueryData<VideoListResponse>(key, { videos: old.videos.map((v) => (v.id === video.id ? { ...v, ...patch } : v)) });
    undo.push(() => setQueryData(key, old));
  }
  const one = getQueryData<VideoWithStateResponse>(videoKey(video.id));
  setQueryData<VideoWithStateResponse>(videoKey(video.id), { video: { ...(one?.video ?? video), ...patch } });
  // Nothing was cached for the video itself: undoing puts back the video as it was handed in.
  undo.push(() => setQueryData<VideoWithStateResponse>(videoKey(video.id), one ?? { video }));
  return () => undo.forEach((u) => u());
}

/** Takes a removed video out of the cached lists. */
export function dropCachedVideo(video: VideoWithPublishState) {
  for (const key of new Set([videosKey(), videosKey(video.projectId)])) {
    const old = getQueryData<VideoListResponse>(key);
    if (old) setQueryData<VideoListResponse>(key, { videos: old.videos.filter((v) => v.id !== video.id) });
  }
}

// ---------- voiceovers ----------

const isRunning = (v: VoiceoverView) => v.jobStatus === "queued" || v.jobStatus === "running";

/**
 * A project's voiceovers, or all of them. While a voice job runs it looks again every 5 s; asking
 * for each running job also lets the server notice one that went quiet.
 */
export function useVoiceovers(projectId?: string) {
  const list = useQuery(voiceoversKey(projectId), () => listVoiceovers(projectId));
  const running = (list.data?.voiceovers ?? []).filter(isRunning).map((v) => v.id);
  const { reload } = list;
  useRefreshWhile(running.length > 0, () => Promise.all(running.map((id) => getVoiceover(id).catch(() => null))).then(() => reload()), POLL_MS);
  return list;
}

export interface VoiceoverFilters {
  q: string;
  project: string;
  voice: string;
}

export function useVoiceoverFilters() {
  const [url, setUrl] = useUrlFields({ q: "", project: "", voice: "", voiceover: "" });
  return {
    filters: { q: url.q, project: url.project, voice: url.voice } satisfies VoiceoverFilters,
    openId: url.voiceover,
    setOpenId: (voiceover: string) => setUrl({ voiceover }),
    set: (patch: Partial<Record<keyof VoiceoverFilters, string>>) => setUrl(patch),
    clear: () => setUrl({ q: "", project: "", voice: "" }),
  };
}

export const voiceNameOf = (v: VoiceoverView) => v.voiceName || v.voiceId;

export function filterVoiceovers(all: VoiceoverView[], f: VoiceoverFilters): VoiceoverView[] {
  return all.filter(
    (v) =>
      (!f.project || v.projectId === f.project) &&
      (!f.voice || voiceNameOf(v) === f.voice) &&
      matchesQuery(`${v.title} ${v.script} ${v.projectName} ${v.voiceName}`, f.q),
  );
}
