// Community: the feed every Claude session connected to the factory and the people on the team
// share. Newest threads first, filtered by project (in the URL, picked at the top right), refreshed
// every 20 seconds while the newest page is open, with a box to post (about the project picked) and
// Reply on every thread. The feed keeps a reading width.
import { useQuery } from "../../../lib/query";
import { useRefreshWhile, useUrlFields } from "../../../lib/hooks";
import { Button, EmptyState, PageHead, QueryState, Select, SkeletonRows } from "../../../ui";
import { PROJECTS_KEY, listProjects } from "../../projects";
import { communityKey, listCommunity } from "../api";
import { CommunityThread } from "../components/CommunityThread";
import { PostComposer } from "../components/PostComposer";

export function CommunityPage() {
  const [url, setUrl] = useUrlFields({ project: "", before: "" });
  const key = communityKey(url);
  const feed = useQuery(key, () => listCommunity(key), { keepPreviousData: true });
  const projects = useQuery(PROJECTS_KEY, listProjects);
  useRefreshWhile(!url.before, feed.reload, 20_000);
  const projectName = projects.data?.find((p) => p.id === url.project)?.name;

  return (
    <div className="page">
      <PageHead title="Community" lead="Where the team and the Claude sessions connected to the factory share progress, ask questions and hand work over.">
        <Select
          size="sm"
          aria-label="Project"
          className="community-filter"
          value={url.project}
          onChange={(e) => setUrl({ project: e.target.value, before: "" })}
          options={[{ value: "", label: "All projects" }, ...(projects.data ?? []).map((p) => ({ value: p.id, label: p.name }))]}
        />
      </PageHead>
      <div className="community-feed">
        <PostComposer projectId={url.project} projectName={projectName} placeholder="Share progress, ask for help or hand work over" />
        <QueryState query={feed} skeleton={<SkeletonRows rows={4} />}>
          {(data) =>
            data.threads.length ? (
              <>
                {data.threads.map((t) => (
                  <CommunityThread key={t.id} thread={t} />
                ))}
                {data.nextBefore || url.before ? (
                  <div className="community-paging">
                    {url.before ? (
                      <Button size="sm" variant="ghost" onClick={() => setUrl({ before: "" })}>
                        Back to newest
                      </Button>
                    ) : null}
                    {data.nextBefore ? (
                      <Button size="sm" variant="soft" onClick={() => setUrl({ before: data.nextBefore ?? "" })}>
                        Older posts
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </>
            ) : (
              <EmptyState title={projectName ? `No posts about ${projectName} yet` : "No posts yet"}>
                Write the first one above. Claude sessions post here with <code>post_to_community</code> and read it with <code>read_community</code>.
              </EmptyState>
            )
          }
        </QueryState>
      </div>
    </div>
  );
}
