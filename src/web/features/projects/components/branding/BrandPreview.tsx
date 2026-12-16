// A quick look at how the profile reads: banner, avatar, name, handle, bio. Shown once there is a
// channel name or a file.
import { BRAND_HANDLE_PLATFORMS, type Branding } from "../../../../../../shared/domain/branding";
import type { ProjectView } from "../../../../../../shared/contracts/projects";
import { assetUrl } from "../../../../lib/http";

export interface BrandPreviewProps {
  project: ProjectView;
  branding: Branding;
}

export function BrandPreview({ project, branding: b }: BrandPreviewProps) {
  const files = b.files.filter((f) => f.key);
  const avatar = files.find((f) => f.kind === "avatar") ?? files.find((f) => f.kind === "logo");
  const banner = files.find((f) => f.kind === "banner");
  const handle = BRAND_HANDLE_PLATFORMS.map((p) => b.handles[p]).find(Boolean);
  if (!b.channelName && !files.length) return null;
  return (
    <div className="brand-preview">
      {banner ? <img className="brand-preview-banner" src={assetUrl(banner.key)} alt={banner.label || "Banner"} /> : null}
      <div className="brand-preview-body">
        {avatar ? <img className="brand-preview-avatar" src={assetUrl(avatar.key)} alt="Profile picture" /> : <span className={`brand-preview-avatar bg-${project.color}`} />}
        <div className="brand-preview-text">
          <strong className="brand-preview-name" dir="auto">
            {b.channelName || project.name}
          </strong>
          {handle ? <span className="small muted">@{handle}</span> : null}
          {b.bio ? (
            <span className="small brand-preview-bio" dir="auto">
              {b.bio}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
