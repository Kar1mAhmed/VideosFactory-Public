// The channel's handles, one per platform, without the @. A filled handle gets a link to check
// whether it is free.
import { BRAND_HANDLE_LABELS, BRAND_HANDLE_PLATFORMS, handleUrl, normalizeHandle, type Branding } from "../../../../../../shared/domain/branding";
import { buttonClass, Input } from "../../../../ui";

export interface HandlesListProps {
  handles: Branding["handles"];
  onChange: (handles: Branding["handles"]) => void;
}

export function HandlesList({ handles, onChange }: HandlesListProps) {
  return (
    <fieldset className="field wide projects-fieldset">
      <legend className="label">Handles</legend>
      <div className="projects-rows">
        {BRAND_HANDLE_PLATFORMS.map((p) => {
          const h = handles[p] ?? "";
          return (
            <div key={p} className="projects-handle">
              <span className="small projects-handle-name">{BRAND_HANDLE_LABELS[p]}</span>
              <Input
                aria-label={`${BRAND_HANDLE_LABELS[p]} handle`}
                placeholder="handle"
                value={h}
                onChange={(e) => onChange({ ...handles, [p]: e.target.value })}
                onBlur={(e) => onChange({ ...handles, [p]: normalizeHandle(e.target.value) })}
              />
              {h ? (
                <a className={buttonClass({ variant: "ghost", size: "sm" })} href={handleUrl(p, normalizeHandle(h))} target="_blank" rel="noreferrer">
                  Open
                </a>
              ) : (
                <span className="projects-handle-gap" />
              )}
            </div>
          );
        })}
      </div>
      <span className="help">Without the @. Try to get the same one everywhere; open a link to check it is free.</span>
    </fieldset>
  );
}
