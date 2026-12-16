// "Channels": per project, its connected channels with what is live, waiting and failed on each.
// A channel opens its videos in the view that most needs a look.
import type { SocialAccountView } from "../../../../../shared/contracts/publishing";
import type { ProjectListItem } from "../../../../../shared/contracts/projects";
import { PLATFORMS } from "../../../../../shared/domain/platforms";
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import { EmptyState, LinkButton, Pressable } from "../../../ui";
import type { Scope, View } from "../hooks";
import { PLATFORM_LABELS, PLATFORM_SHORT } from "../labels";
import { channelStats } from "../scope";

export interface ChannelsViewProps {
  accounts: SocialAccountView[];
  projects: Pick<ProjectListItem, "id" | "name">[];
  videos: VideoWithPublishState[];
  scope: Scope;
  onPick: (accountId: string, view: View) => void;
}

const statusLine = (a: SocialAccountView) =>
  a.status === "connected" ? "Connected" : a.status === "error" ? `Needs attention${a.errorMessage ? `: ${a.errorMessage}` : ""}` : "Not finished connecting";

export function ChannelsView({ accounts, projects, videos, scope, onPick }: ChannelsViewProps) {
  const stats = channelStats(videos);
  const shown = projects.filter((p) => !scope.project || p.id === scope.project);
  if (!shown.length)
    return (
      <EmptyState title="No projects yet" action={<LinkButton to="/projects/new">New project</LinkButton>}>
        Channels belong to a project. Create a project first, then connect its channels.
      </EmptyState>
    );
  return (
    <div className="pub-channels">
      {shown.map((project) => {
        const list = accounts.filter((a) => a.projectId === project.id && (!scope.platform || a.platform === scope.platform));
        const missing = PLATFORMS.filter(
          (pl) => (!scope.platform || pl === scope.platform) && !accounts.some((a) => a.projectId === project.id && a.platform === pl),
        );
        return (
          <section key={project.id} className="pub-chan-project" aria-labelledby={`pub-chan-${project.id}`}>
            <header className="pub-chan-head">
              <h2 className="h3" id={`pub-chan-${project.id}`}>
                {project.name}
              </h2>
              <LinkButton variant="ghost" size="sm" to={`/projects/${project.id}/distribution`}>
                {list.length ? "Manage channels" : "Connect a channel"}
              </LinkButton>
            </header>
            {list.length ? (
              <ul className="pub-chan-list">
                {list.map((a) => {
                  const s = stats.get(a.id) ?? { live: 0, pending: 0, failed: 0 };
                  const mark = a.status === "connected" ? "posted" : a.status === "error" ? "failed" : "none";
                  return (
                    <li key={a.id}>
                      <Pressable className="pub-chan" onClick={() => onPick(a.id, s.failed ? "failed" : s.live ? "live" : s.pending ? "scheduled" : "ready")}>
                        <span className={`pmark s-${mark}`} aria-hidden="true">
                          {PLATFORM_SHORT[a.platform]}
                        </span>
                        <span className="pub-chan-name">
                          <strong>{a.displayName || "Unnamed channel"}</strong>
                          <span className="small muted">
                            {PLATFORM_LABELS[a.platform]} · {statusLine(a)}
                          </span>
                        </span>
                        <span className="pub-chan-stats small">
                          <span>
                            <strong>{s.live}</strong> live
                          </span>
                          {s.pending ? <span className="pstate s-scheduled">{s.pending} scheduled</span> : null}
                          {s.failed ? <span className="pstate s-failed">{s.failed} failed</span> : null}
                        </span>
                        <span aria-hidden="true" className="muted">
                          →
                        </span>
                        <span className="sr">Show this channel&apos;s videos</span>
                      </Pressable>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="small muted">No channel{scope.platform ? ` on ${PLATFORM_LABELS[scope.platform]}` : ""} yet.</p>
            )}
            {list.length && missing.length ? <p className="small muted">Not connected: {missing.map((m) => PLATFORM_LABELS[m]).join(", ")}.</p> : null}
          </section>
        );
      })}
    </div>
  );
}
