// Where an account's token stands: renews itself, or expires and needs a new one.
import type { SocialAccountView } from "../../../../../shared/contracts/publishing";
import { exactTime } from "../../../lib/format";

export interface TokenStateProps {
  account: SocialAccountView;
}

export function TokenState({ account: a }: TokenStateProps) {
  if (a.canRefresh) {
    // Connected with Google but the analytics box was unticked: views work, watch time does not.
    const noStats = a.platform === "youtube" && a.scope && !a.scope.includes("yt-analytics.readonly");
    return (
      <span className="token-state">
        <span className="muted">✓ Renews its token automatically</span>
        {noStats ? <span className="token-warn">No analytics permission: watch time won&apos;t show. Reconnect and tick every box.</span> : null}
      </span>
    );
  }
  if (!a.tokenExpiresAt)
    return a.platform === "youtube" ? (
      <span className="token-state">
        <span className="token-warn">Pasted token: stops working after about an hour. Reconnect with Google.</span>
      </span>
    ) : null;
  const expired = Date.parse(a.tokenExpiresAt) < Date.now();
  return (
    <span className="token-state">
      <span className={expired ? "token-danger" : "token-warn"}>
        Token {expired ? "expired" : "expires"} {exactTime(a.tokenExpiresAt)}
        {a.platform === "youtube" ? ". Reconnect with Google." : "."}
      </span>
    </span>
  );
}
