// A project's Distribution tab: the channels its videos are published to, any number per
// platform. YouTube connects with Google sign-in (by an admin, or by the channel's owner through a
// connect link); Facebook, Instagram and TikTok with their own sign-in or a pasted token. A sign-in
// leaves the dashboard and comes back here with ?connected=… or ?oauth_error=….
import { PLATFORMS } from "../../../../../shared/domain/platforms";
import { useUrlFields } from "../../../lib/hooks";
import { useQuery } from "../../../lib/query";
import { useIsCreator } from "../../auth";
import { QueryState, SkeletonRows } from "../../../ui";
import { PROJECTS_KEY, listProjects } from "../../projects";
import { accountsKey, connectLinksKey, listConnectLinks, listSocialAccounts } from "../api";
import { ConnectNotice } from "./ConnectNotice";
import { PlatformSection } from "./PlatformSection";

export interface DistributionTabProps {
  project: { id: string; name: string };
}

export function DistributionTab({ project }: DistributionTabProps) {
  // A sign-in comes back here with ?connected=… or ?oauth_error=…; dismissing the notice clears them.
  const [url, setUrl] = useUrlFields({ connected: "", channel: "", oauth_error: "", warn: "" });
  const accounts = useQuery(accountsKey(project.id), () => listSocialAccounts(project.id));
  const projects = useQuery(PROJECTS_KEY, listProjects);
  // Connect links are for admins; a creator connects their own accounts by signing in.
  const links = useQuery(useIsCreator() ? null : connectLinksKey(project.id), () => listConnectLinks(project.id));

  return (
    <div className="distribution">
      <ConnectNotice
        connected={url.connected}
        channel={url.channel}
        oauthError={url.oauth_error}
        noAnalytics={url.warn === "analytics"}
        onDismiss={() => setUrl({ connected: "", channel: "", oauth_error: "", warn: "" })}
      />
      <QueryState query={accounts} skeleton={<SkeletonRows rows={4} />}>
        {(data) => {
          const live = data.accounts.filter((a) => a.status === "connected").length;
          return (
            <>
              <p className="muted prose distribution-lead">
                The accounts this project&apos;s videos are published to. When you approve a video, these are ticked by default.{" "}
                {live ? <strong>{live} connected.</strong> : <strong className="pwarn">No account connected yet: approved videos have nowhere to go.</strong>}
              </p>
              {PLATFORMS.map((platform) => (
                <PlatformSection
                  key={platform}
                  platform={platform}
                  project={project}
                  accounts={data.accounts.filter((a) => a.platform === platform)}
                  projects={projects.data ?? []}
                  googleReady={data.googleReady}
                  oauthReady={data.oauthReady ?? {}}
                  links={links.data ?? []}
                />
              ))}
              <p className="small muted">
                How to connect channels: <code>docs/connect-youtube.md</code> (YouTube, also for channel owners) and <code>docs/connect-platforms.md</code>{" "}
                (Facebook, Instagram, TikTok) in the repo.
              </p>
            </>
          );
        }}
      </QueryState>
    </div>
  );
}
