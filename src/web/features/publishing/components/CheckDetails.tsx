// Inside a platform row: what the platform check found (each finding with its rule on the Rules
// page and its official source), "Publish anyway" for warnings nobody has accepted yet, and what
// the video can earn there.
import type { CheckView } from "../../../../../shared/contracts/publishing";
import type { Platform } from "../../../../../shared/domain/platforms";
import { Link } from "react-router-dom";
import type { Finding } from "../../../../../shared/domain/platforms";
import { when } from "../../../lib/format";
import { Button } from "../../../ui";
import { PLATFORM_LABELS } from "../labels";

export interface CheckDetailsProps {
  check: CheckView;
  /** Accepts the warnings of this platform. */
  onAcknowledge: (platform: Platform) => void;
  pending: boolean;
  /** Says "Publishable as is." when there is nothing to fix (the checks list); the posts panel leaves it out. */
  showPass?: boolean;
  /** A heading over the findings (the posts panel, where the findings sit under the channels). */
  heading?: string;
}

/** The rule behind a finding, linked to the Rules page, and its official source. Older findings carry neither. */
function FindingRef({ finding: f }: { finding: Finding }) {
  if (!f.source) return null;
  return (
    <span className="pfinding-ref">
      <Link to={`/publishing/rules?rule=${encodeURIComponent(f.rule)}`}>{f.rule}</Link> ·{" "}
      <a href={f.source} target="_blank" rel="noopener noreferrer">
        source
      </a>
    </span>
  );
}

export function CheckDetails({ check, onAcknowledge, pending, showPass, heading }: CheckDetailsProps) {
  const problems = check.findings.filter((f) => f.level !== "info");
  const info = check.findings.filter((f) => f.level === "info");
  const acked = check.verdict === "warn" && !!check.acknowledgedBy;
  const label = PLATFORM_LABELS[check.platform];
  if (!problems.length && !info.length && !showPass) return null;
  return (
    <>
      {problems.length || showPass ? (
        <div className={heading ? "pearn" : "pcheck-findings"}>
          {heading ? <span className="pearn-title">{heading}</span> : null}
          <ul className="pfindings">
            {problems.map((f) => (
              <li key={f.rule} className={f.level}>
                {f.message} <FindingRef finding={f} />
              </li>
            ))}
            {!problems.length ? <li className="pass">Publishable as is.</li> : null}
          </ul>
          {check.verdict === "warn" ? (
            acked ? (
              <p className="small muted">
                Warnings accepted by {check.acknowledgedBy}, {when(check.acknowledgedAt ?? check.checkedAt)}.
              </p>
            ) : (
              <Button variant="ghost" size="sm" className="pself-start" pending={pending} onClick={() => onAcknowledge(check.platform)}>
                Publish anyway on {label}
              </Button>
            )
          ) : null}
        </div>
      ) : null}
      {info.length ? (
        <div className="pearn">
          <span className="pearn-title">Earning on {label}</span>
          {info.map((f) => (
            <p key={f.rule} className="small muted">
              {f.message} <FindingRef finding={f} />
            </p>
          ))}
        </div>
      ) : null}
    </>
  );
}
