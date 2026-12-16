// One platform on a project's Distribution tab: how it connects, its accounts, and the way to add
// one. "Connect with …" buttons show only when that sign-in's secrets are set on the Worker.
import { useState } from "react";
import type { ConnectLinkView, SocialAccountView } from "../../../../../shared/contracts/publishing";
import type { Platform } from "../../../../../shared/domain/platforms";
import { Button, buttonClass } from "../../../ui";
import { providerConnectUrl } from "../api";
import { PLATFORM_NOTES, signInFor, type OAuthReady } from "../connect";
import { PLATFORM_LABELS } from "../labels";
import { AccountsTable } from "./AccountsTable";
import { AddAccountForm } from "./AddAccountForm";
import { AddYouTubeChannel } from "./AddYouTubeChannel";
import { ConnectLinks } from "./ConnectLinks";

export interface PlatformSectionProps {
  platform: Platform;
  project: { id: string; name: string };
  accounts: SocialAccountView[];
  projects: { id: string; name: string }[];
  googleReady: boolean;
  oauthReady: OAuthReady;
  /** YouTube only: the project's connect links. */
  links: ConnectLinkView[];
}

export function PlatformSection({ platform, project, accounts, projects, googleReady, oauthReady, links }: PlatformSectionProps) {
  const [adding, setAdding] = useState(false);
  const label = PLATFORM_LABELS[platform];
  const via = signInFor(platform, oauthReady);
  const connected = accounts.filter((a) => a.status === "connected").length;
  return (
    <section className="platform-section" aria-labelledby={`dist-${platform}`}>
      <div className="platform-section-head">
        <h2 className="h3" id={`dist-${platform}`}>
          {label} <span className="count">{connected} connected</span>
        </h2>
        {platform !== "youtube" ? (
          <div className="row">
            {via ? (
              <a className={buttonClass({ size: "sm" })} href={providerConnectUrl(via, project.id)}>
                Connect with {PLATFORM_LABELS[via]}
              </a>
            ) : null}
            <Button variant="ghost" size="sm" aria-expanded={adding} onClick={() => setAdding((v) => !v)}>
              {via ? "Paste a token instead" : `Add ${label} account`}
            </Button>
          </div>
        ) : null}
      </div>
      <p className="small muted">{PLATFORM_NOTES[platform]}</p>
      {platform !== "youtube" && !via ? (
        <p className="small pwarn">
          {label} sign-in is not set up yet, so only a pasted token works (and it stops when the token expires). Setup: <code>docs/connect-platforms.md</code>.
        </p>
      ) : null}
      {accounts.length ? <AccountsTable accounts={accounts} projects={projects} googleReady={googleReady} oauthReady={oauthReady} /> : null}
      {platform === "youtube" ? (
        <>
          <AddYouTubeChannel project={project} googleReady={googleReady} />
          <ConnectLinks links={links} />
        </>
      ) : adding ? (
        <AddAccountForm platform={platform} projectId={project.id} onDone={() => setAdding(false)} />
      ) : null}
    </section>
  );
}
