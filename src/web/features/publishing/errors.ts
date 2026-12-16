// A failed post told in plain words (shared/domain/publish-errors.ts), for toasts and rows.
import { friendlyPublishError } from "../../../../shared/domain/publish-errors";
import type { Platform } from "../../../../shared/domain/platforms";

/** "Cats TT: TikTok had a problem on its side. Wait a few minutes, then post again." */
export function postFailedLine(channel: string, platform: Platform, raw: string): string {
  const e = friendlyPublishError(raw, platform);
  return `${channel}: ${e.message} ${e.fix}`;
}
