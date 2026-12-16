// The videos, for the whole factory or for one project. Filters and the open video are in the URL
// ("Mine only" on the Videos page also stays on for the tab's life);
// the list pages by "Show more" and refreshes itself while a file uploads.
import { useEffect, useMemo } from "react";
import { useShowMore } from "../../../lib/hooks";
import { useQuery } from "../../../lib/query";
import { useAuth } from "../../auth";
import { PROJECTS_KEY, listProjects } from "../../projects";
import { Button, EmptyState, LinkButton, QueryState, ShowMore, SkeletonRows, useToast } from "../../../ui";
import { PlatformLegend } from "../../publishing";
import { getVideo, videoKey } from "../api";
import { useFilteredVideos, useVideoFilters, useVideos } from "../hooks";
import { VideoModal } from "./VideoModal";
import { VideosTable } from "./VideosTable";
import { VideosToolbar } from "./VideosToolbar";

const STEP = 100;

export interface VideosListProps {
  projectId?: string;
}

export function VideosList({ projectId }: VideosListProps) {
  const list = useVideos(projectId);
  const { filters, openId, setOpenId, set, clear } = useVideoFilters({ rememberMine: !projectId });
  const all = list.data?.videos;
  // "Mine only" (Videos page only): the videos of the projects the person owns, from the cached project list.
  const { user } = useAuth();
  const mineOn = !projectId && filters.mine === "1";
  const projects = useQuery(mineOn ? PROJECTS_KEY : null, listProjects);
  const myProjects = useMemo(
    () => (mineOn && projects.data ? new Set(projects.data.filter((p) => p.ownerId === user.id).map((p) => p.id)) : null),
    [mineOn, projects.data, user.id],
  );
  const shown = useFilteredVideos(all, projectId ? { ...filters, mine: "" } : filters, myProjects);
  const { count, more } = useShowMore(STEP, JSON.stringify([projectId, filters]));
  // A video opened by a link may not be in this list (another project, a filter): load it alone.
  const inList = openId ? all?.find((v) => v.id === openId) : undefined;
  const alone = useQuery(openId && all && !inList ? videoKey(openId) : null, () => getVideo(openId));
  const open = inList ?? alone.data?.video;
  // A link to a video that cannot be loaded (removed, mistyped) says so and leaves the URL.
  const toast = useToast();
  const missing = Boolean(openId && alone.error && !open);
  useEffect(() => {
    if (!missing) return;
    toast(`Could not open that video: ${alone.error}`, { tone: "danger" });
    setOpenId("");
  }, [missing, alone.error, toast, setOpenId]);

  return (
    <>
      <QueryState
        query={list}
        skeleton={<SkeletonRows rows={6} thumb />}
        isEmpty={(d) => !d.videos.length}
        empty={
          <EmptyState
            title="No videos yet"
            action={
              <LinkButton variant="ghost" to={projectId ? `/projects/${projectId}/scripts` : "/"}>
                {projectId ? "Go to the scripts" : "Open a project"}
              </LinkButton>
            }
          >
            When a Claude session finishes a video it registers it here, with its script, voiceover and the sounds it used.
          </EmptyState>
        }
      >
        {(d) => (
          <>
            <VideosToolbar all={d.videos} filters={filters} inProject={Boolean(projectId)} onChange={set} />
            {shown.length ? (
              <>
                <VideosTable videos={shown.slice(0, count)} inProject={Boolean(projectId)} onOpen={setOpenId} />
                <ShowMore shown={Math.min(count, shown.length)} total={shown.length} step={STEP} onMore={more} />
              </>
            ) : (
              <EmptyState
                title="Nothing matches"
                compact
                action={
                  <Button variant="ghost" size="sm" onClick={clear}>
                    Clear search and filters
                  </Button>
                }
              />
            )}
            <div className="row between">
              <p className="small muted">
                {shown.length === d.videos.length ? `${d.videos.length} videos` : `${shown.length} of ${d.videos.length} videos match`}
              </p>
              <PlatformLegend />
            </div>
          </>
        )}
      </QueryState>
      {open ? <VideoModal key={open.id} video={open} onClose={() => setOpenId("")} /> : null}
    </>
  );
}
