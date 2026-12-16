// A stored platform check as the review card shows it (CheckView in shared/contracts/publishing.ts).
import type { CheckView } from "../../../../shared/contracts/publishing";
import type { PlatformCheck } from "../../../../shared/domain/platforms";
import type { CheckRow } from "./checks.repo";

export const checkView = (r: CheckRow): CheckView => ({
  platform: r.platform as CheckView["platform"],
  verdict: r.verdict as CheckView["verdict"],
  findings: JSON.parse(r.findings_json) as PlatformCheck["findings"],
  acknowledgedBy: r.acknowledged_by,
  acknowledgedAt: r.acknowledged_at,
  checkedAt: r.checked_at,
});
