// An image row as the tools see it (ImageView in shared/contracts/images.ts).
import type { ImageView } from "../../../../shared/contracts/images";
import { parseJson } from "../../platform/db";
import type { ImageRow } from "./images.repo";

export const imageView = (r: ImageRow): ImageView => ({
  id: r.id,
  slug: r.slug,
  kind: r.kind,
  name: r.name,
  subject: r.subject,
  description: r.description,
  tags: parseJson<string[]>(r.tags_json, []),
  fileUrl: r.file_url,
  searchTerms: r.search_terms,
  hasStoredCopy: Boolean(r.file_key),
  width: r.width,
  height: r.height,
  source: r.source,
  sourceUrl: r.source_url,
  author: r.author,
  license: r.license,
  credit: r.credit,
  rights: r.rights,
  notes: r.notes,
  useCount: r.use_count,
  lastUsedAt: r.last_used_at,
  createdByName: r.created_by_name ?? null,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});
