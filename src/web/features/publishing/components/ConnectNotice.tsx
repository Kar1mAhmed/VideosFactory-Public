// What a sign-in round trip came back with: the platform sends the person back to the dashboard
// with ?connected=<platform>&channel=<names>, ?warn=analytics or ?oauth_error=<message>.
import { Button } from "../../../ui";
import { PLATFORM_LABELS } from "../labels";

export interface ConnectNoticeProps {
  connected: string;
  channel: string;
  oauthError: string;
  /** Connected with Google but the analytics permission was unticked. */
  noAnalytics?: boolean;
  onDismiss: () => void;
}

const platformName = (p: string) => (p in PLATFORM_LABELS ? PLATFORM_LABELS[p as keyof typeof PLATFORM_LABELS] : p);

export function ConnectNotice({ connected, channel, oauthError, noAnalytics, onDismiss }: ConnectNoticeProps) {
  if (!connected && !oauthError && !noAnalytics) return null;
  return (
    <div className="connect-notices">
      {connected ? (
        <div className="notice ok connect-notice" role="status">
          <span>{channel ? `${channel} (${platformName(connected)})` : platformName(connected)} connected. Its token now renews automatically.</span>
          <Button variant="ghost" size="sm" onClick={onDismiss}>
            Dismiss
          </Button>
        </div>
      ) : null}
      {noAnalytics ? (
        <div className="notice danger connect-notice" role="alert">
          <span>
            The &quot;View YouTube Analytics reports&quot; permission was unticked, so watch time and % watched will not show for this channel. Click{" "}
            <strong>Reconnect</strong> on it and tick every box.
          </span>
          {connected ? null : (
            <Button variant="ghost" size="sm" onClick={onDismiss}>
              Dismiss
            </Button>
          )}
        </div>
      ) : null}
      {oauthError ? (
        <div className="notice danger connect-notice" role="alert">
          <span>Could not connect: {oauthError}</span>
          <Button variant="ghost" size="sm" onClick={onDismiss}>
            Dismiss
          </Button>
        </div>
      ) : null}
    </div>
  );
}
