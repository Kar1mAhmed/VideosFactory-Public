// Publishing: one scope (project, platform, channel) picked at the top; the tiles count what is in
// that scope and switch the view below. Everything lives in the URL, so any view can be linked.
// While a post is due or uploading (or a file is still arriving) the lists refresh on their own.
import { Suspense, useEffect, useMemo, useState } from "react";
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import { invalidate, useQuery } from "../../../lib/query";
import { LinkButton, PageHead, QueryState, SkeletonRows, useToast } from "../../../ui";
import { VIDEOS_KEY, listVideos, mediaPagesModule, videosKey } from "../../media";
import { PROJECTS_KEY, listProjects } from "../../projects";
import { ACCOUNTS_KEY, listSocialAccounts } from "../api";
import { usePublishingUrl, useVideosBusy, type Scope, type View } from "../hooks";
import { PLATFORM_LABELS } from "../labels";
import { countViews, inProject, viewsOf } from "../scope";
import { ChannelsView } from "../components/ChannelsView";
import { ConnectNotice } from "../components/ConnectNotice";
import { PostsView } from "../components/PostsView";
import { ReviewModal } from "../components/ReviewModal";
import { ReviewView } from "../components/ReviewView";
import { ScopeBar } from "../components/ScopeBar";
import { ViewTiles } from "../components/ViewTiles";
import { useRefreshWhile } from "../../../lib/hooks";

const VideoModal = mediaPagesModule.page("VideoModal");

function emptyText(view: View, scope: Scope, channelName: string | undefined) {
  if (view === "ready")
    return `Every approved video ${channelName ? `is on ${channelName}` : scope.platform ? `is on ${PLATFORM_LABELS[scope.platform]}` : "is live somewhere"} or on its way.`;
  if (view === "failed") return "No failed posts. Good.";
  if (view === "scheduled") return "Nothing is waiting to post.";
  return "Nothing is live in this scope yet.";
}

export function PublishingPage() {
  const url = usePublishingUrl();
  const { view, scope, set } = url;
  const toast = useToast();

  const accountsQuery = useQuery(ACCOUNTS_KEY, () => listSocialAccounts());
  const projectsQuery = useQuery(PROJECTS_KEY, listProjects);
  const videosQuery = useQuery(videosKey(), () => listVideos());
  const accounts = useMemo(() => (accountsQuery.data?.accounts ?? []).filter((a) => a.status !== "revoked"), [accountsQuery.data]);
  const projects = projectsQuery.data ?? [];
  const videos = videosQuery.data?.videos;

  const [open, setOpen] = useState<VideoWithPublishState | null>(null);
  const [reviewing, setReviewing] = useState<VideoWithPublishState | null>(null);
  const [sending, setSending] = useState<VideoWithPublishState | null>(null);

  // A video's Platforms tab links here with ?send=<video id> to open the send dialog, once the
  // videos and the channels are both loaded (the dialog lists the channels).
  const accountsLoaded = Boolean(accountsQuery.data);
  useEffect(() => {
    if (!url.send || !videos || !accountsLoaded) return;
    const v = videos.find((x) => x.id === url.send);
    if (v) setSending(v);
    else toast("That video is not in the list any more.", { tone: "danger" });
    set({ send: "" });
  }, [url.send, videos, accountsLoaded, set, toast]);

  // The video dialog's code loads behind the page, so a row opens at once.
  useEffect(() => {
    mediaPagesModule.preload().catch(() => {});
  }, []);

  // Reload on an interval only while something will change by itself; never while the tab is hidden.
  useRefreshWhile(useVideosBusy(videos), videosQuery.reload);

  const counts = useMemo(() => (videos && accountsQuery.data ? countViews(videos, accounts, scope) : null), [videos, accountsQuery.data, accounts, scope]);
  const channel = accounts.find((a) => a.id === scope.channel);
  const both = {
    data: videos && accountsQuery.data ? videos : undefined,
    error: videosQuery.error ?? accountsQuery.error,
    reload: () => void Promise.all([videosQuery.reload(), accountsQuery.reload()]),
  };
  const refreshVideos = (changed: boolean) => {
    if (changed) void invalidate(VIDEOS_KEY);
  };

  return (
    <div className="page">
      <PageHead
        title="Publishing"
        lead="Approve finished videos, send them to channels, and see where every video is live. Pick a project, platform or channel to narrow everything below."
      >
        <LinkButton to="/publishing/rules" variant="ghost">
          Platform rules
        </LinkButton>
      </PageHead>

      <ConnectNotice
        connected={url.connected}
        channel={url.connectedChannel}
        oauthError={url.oauthError}
        noAnalytics={url.noAnalytics}
        onDismiss={() => set({ connected: "", channel: "", oauth_error: "", warn: "" })}
      />

      <ScopeBar scope={scope} projects={projects} accounts={accounts} onChange={set} />
      <ViewTiles view={view} counts={counts} onChange={(next) => set({ view: next })} />

      <QueryState query={both} skeleton={<SkeletonRows rows={6} thumb />}>
        {(all) => {
          const list = inProject(all, scope);
          if (view === "channels")
            return (
              <ChannelsView
                accounts={accounts}
                projects={projects}
                videos={all}
                scope={scope}
                onPick={(id, next) => {
                  const a = accounts.find((x) => x.id === id);
                  set({ channel_id: id, platform: a?.platform ?? "", project: a?.projectId ?? scope.project, view: next });
                }}
              />
            );
          if (view === "review")
            return <ReviewView videos={list.filter((v) => v.status === "review")} scoped={!!(scope.platform || scope.channel)} onOpen={setReviewing} />;
          return (
            <PostsView
              view={view}
              videos={list.filter((v) => viewsOf(v, scope)[view])}
              scope={scope}
              onOpen={setOpen}
              onSend={setSending}
              empty={emptyText(view, scope, channel?.displayName)}
            />
          );
        }}
      </QueryState>

      {open ? (
        <Suspense fallback={null}>
          <VideoModal
            video={open}
            onClose={(changed) => {
              setOpen(null);
              refreshVideos(changed);
            }}
          />
        </Suspense>
      ) : null}
      {reviewing ? (
        <ReviewModal
          video={reviewing}
          accounts={accounts}
          onClose={(changed) => {
            setReviewing(null);
            refreshVideos(changed);
          }}
        />
      ) : null}
      {sending ? (
        <ReviewModal
          video={sending}
          accounts={accounts}
          mode="publish"
          onClose={(changed) => {
            setSending(null);
            refreshVideos(changed);
          }}
        />
      ) : null}
    </div>
  );
}
