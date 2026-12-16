// Style rows as the API sends them (types in shared/contracts/styles.ts).
import type { StyleDetailView, StyleListItem } from "../../../../shared/contracts/styles";
import { exampleFrameCount, normalizePackage } from "../../../../shared/domain/style";
import { parseJson } from "../../platform/db";
import type { StyleWithTokensRow } from "./styles.repo";
import type { StyleDetail } from "./styles.types";

export function styleListItem(r: StyleWithTokensRow): StyleListItem {
  const pkg = normalizePackage({ tokens: parseJson(r.tokens_json, {}), assets: parseJson(r.assets_json, []) });
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    summary: r.summary,
    scope: r.scope,
    version: r.current_version,
    updatedAt: r.updated_at,
    tokens: pkg.tokens,
    cover: pkg.assets.find((a) => a.kind === "example")?.key ?? null,
    frames: exampleFrameCount(pkg.assets),
    ownerId: r.owner_id,
  };
}

/** The style page: `project` is the project that owns a project copy (the route asks projects for it). */
export function styleDetailView({ loaded, versions }: StyleDetail, project: { id: string; name: string } | null): StyleDetailView {
  const s = loaded.style;
  return {
    style: {
      id: s.id,
      slug: s.slug,
      name: s.name,
      summary: s.summary,
      scope: s.scope,
      project,
      originStyleId: s.origin_style_id,
      originVersion: s.origin_version,
      currentVersion: s.current_version,
      updatedAt: s.updated_at,
      ownerId: s.owner_id,
    },
    version: loaded.version,
    package: loaded.package,
    versions,
  };
}
