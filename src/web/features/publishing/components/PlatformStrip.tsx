// Four small marks, one per platform, always in the same order (YT, TT, IG, FB), so "where is it
// missing" reads at a glance. A posted mark links to the post.
import type { PlatformPublish } from "../../../../../shared/domain/publishing";
import { PLATFORM_LABELS, PLATFORM_SHORT, STATE_LABEL, STATE_MARK, liveUrl, platformLine } from "../labels";

export interface PlatformStripProps {
  platforms?: PlatformPublish[];
}

export function PlatformStrip({ platforms }: PlatformStripProps) {
  if (!platforms?.length) return null;
  return (
    <span className="pstrip" aria-label={platforms.map((p) => `${PLATFORM_LABELS[p.platform]}: ${STATE_LABEL[p.state]}`).join(", ")}>
      {platforms.map((p) => {
        const title = `${PLATFORM_LABELS[p.platform]}: ${platformLine(p)}`;
        const url = liveUrl(p);
        const body = (
          <>
            {PLATFORM_SHORT[p.platform]}
            {STATE_MARK[p.state] ? <span aria-hidden="true">{STATE_MARK[p.state]}</span> : null}
          </>
        );
        return url ? (
          <a
            key={p.platform}
            className={`pmark s-${p.state}`}
            href={url}
            target="_blank"
            rel="noreferrer"
            title={`${title} (opens the post)`}
            onClick={(e) => e.stopPropagation()}
          >
            {body}
          </a>
        ) : (
          <span key={p.platform} className={`pmark s-${p.state}`} title={title}>
            {body}
          </span>
        );
      })}
    </span>
  );
}
