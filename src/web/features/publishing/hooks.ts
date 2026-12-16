// Publishing hooks: the page's scope and view in the URL, and refreshing while a post is under way.
import { useCallback, useEffect, useMemo, useState } from "react";
import { PLATFORMS, type Platform } from "../../../../shared/domain/platforms";
import type { ChannelPost } from "../../../../shared/domain/publishing";
import type { VideoWithPublishState } from "../../../../shared/contracts/media";
import { useAction, useUrlFields } from "../../lib/hooks";
import { setQueryData, useQuery } from "../../lib/query";
import { acknowledgeCheck, checksKey, getTikTokCreator, listChecks, tiktokCreatorKey } from "./api";

/** The platform checks of a video, cached under the API path. */
export const useChecks = (videoId: string) => useQuery(checksKey(videoId), () => listChecks(videoId));

/** A TikTok account as TikTok reports it now (who it is, the audiences it can post to). Read fresh
 *  each time the send dialog opens: TikTok's posting rules ask for the latest before a post. */
export const useTikTokCreator = (accountId: string) => useQuery(tiktokCreatorKey(accountId), () => getTikTokCreator(accountId), { staleTime: 0 });

/** "Publish anyway": accepts a platform's warnings and puts the new checks in the cache. */
export function useAcknowledgeCheck(videoId: string, onDone?: () => void) {
  return useAction((platform: Platform) => acknowledgeCheck(videoId, platform), {
    success: "Warnings accepted",
    onSuccess: (checks) => {
      setQueryData(checksKey(videoId), checks);
      onDone?.();
    },
  });
}

/** A scheduled post is watched from this long before it is due (the cron posts it about then). */
const DUE_SOON_MS = 5 * 60_000;
/** The longest timer set at once (a browser runs one over about 24 days at once); it checks again then. */
const MAX_WAIT_MS = 6 * 60 * 60_000;

/** A channel post that changes on its own soon: uploading, or scheduled within a few minutes (or overdue). */
export const isTransient = (c: ChannelPost, now = Date.now()) =>
  c.state === "posting" || (c.state === "scheduled" && (!c.at || Date.parse(c.at) - now <= DUE_SOON_MS));

const postsOf = (v: VideoWithPublishState) => (v.platforms ?? []).flatMap((p) => p.channels);

/** A video whose state will change soon without anyone clicking: a file still arriving, or a post under way or due. */
export const isVideoBusy = (v: VideoWithPublishState, now = Date.now()) =>
  (!v.hasFile && !v.fileRemovedAt && v.status === "review") || postsOf(v).some((c) => isTransient(c, now));

/**
 * True while any of these videos is busy (isVideoBusy). A post scheduled further ahead becomes busy
 * when it gets close: a timer renders again at that moment, so polling starts by itself.
 */
export function useVideosBusy(videos: VideoWithPublishState[] | undefined): boolean {
  const [, wake] = useState(0);
  const now = Date.now();
  const busy = !!videos?.some((v) => isVideoBusy(v, now));
  // The first moment a scheduled post comes within DUE_SOON_MS.
  const next = busy
    ? null
    : (videos ?? [])
        .flatMap(postsOf)
        .filter((c) => c.state === "scheduled" && c.at)
        .map((c) => Date.parse(c.at ?? "") - DUE_SOON_MS)
        .filter((t) => Number.isFinite(t) && t > now)
        .reduce<number | null>((min, t) => (min === null || t < min ? t : min), null);
  useEffect(() => {
    if (next === null) return;
    const wait = Math.min(MAX_WAIT_MS, Math.max(0, next - Date.now()) + 1_000);
    const timer = setTimeout(() => wake((n) => n + 1), wait);
    return () => clearTimeout(timer);
  }, [next]);
  return busy;
}

const VIEWS = ["review", "ready", "scheduled", "failed", "live", "channels"] as const;
export type View = (typeof VIEWS)[number];

// Old links (?tab=queue|status|accounts|channels) still land in the right place.
const OLD_TABS: Record<string, View> = { queue: "review", status: "ready", accounts: "channels", channels: "channels" };

export interface Scope {
  project: string;
  platform: "" | Platform;
  channel: string;
}

/** Everything the URL of the Publishing page says, and one way to change it. */
export interface PublishingUrl {
  view: View;
  scope: Scope;
  /** ?send=<video id>: open the send dialog for that video (from a video's Platforms tab). */
  send: string;
  /** The sign-in round trip: ?connected=<platform>&channel=<names> or ?oauth_error=<message>. */
  connected: string;
  connectedChannel: string;
  oauthError: string;
  /** ?warn=analytics: a YouTube channel was connected without the analytics permission. */
  noAnalytics: boolean;
  /** Sets or clears (empty string) URL parameters, replacing the history entry. Drops the old ?tab. */
  set: (patch: Partial<Record<UrlParam, string>>) => void;
}

const URL_DEFAULTS = { view: "", tab: "", project: "", platform: "", channel_id: "", send: "", connected: "", channel: "", oauth_error: "", warn: "" };
type UrlParam = Exclude<keyof typeof URL_DEFAULTS, "tab">;

const isView = (v: string): v is View => VIEWS.includes(v as View);
const isPlatform = (v: string): v is Platform => PLATFORMS.includes(v as Platform);

export function usePublishingUrl(): PublishingUrl {
  const [url, setUrl] = useUrlFields(URL_DEFAULTS);
  const view: View = isView(url.view) ? url.view : (OLD_TABS[url.tab] ?? "review");
  const platform = isPlatform(url.platform) ? url.platform : "";
  const { project, channel_id: channel } = url;
  const scope = useMemo<Scope>(() => ({ project, platform, channel }), [project, platform, channel]);
  const set = useCallback((patch: Partial<Record<UrlParam, string>>) => setUrl({ ...patch, tab: "" }), [setUrl]);
  return {
    view,
    scope,
    send: url.send,
    connected: url.connected,
    connectedChannel: url.channel,
    oauthError: url.oauth_error,
    noAnalytics: url.warn === "analytics",
    set,
  };
}
