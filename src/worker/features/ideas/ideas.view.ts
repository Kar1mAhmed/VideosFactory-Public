// Idea, picture and note rows as the API sends them (types in shared/contracts/ideas.ts).
import type { IdeaDetail, IdeaImageView, IdeaNoteView, IdeaView } from "../../../../shared/contracts/ideas";
import { parseJson } from "../../platform/db";
import type { IdeaImageRow, IdeaNoteRow, IdeaRow } from "./ideas.repo";

export const ideaView = (r: IdeaRow): IdeaView => ({
  id: r.id,
  number: r.number,
  title: r.title,
  description: r.description,
  url: r.url,
  platform: r.platform,
  tags: parseJson<string[]>(r.tags_json, []),
  status: r.status,
  coverId: r.cover_id,
  assigneeId: r.assignee_id,
  assigneeName: r.assignee_name,
  claimedAt: r.claimed_at,
  result: r.result,
  dropReason: r.drop_reason,
  createdByName: r.created_by_name,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  closedAt: r.closed_at,
  imageCount: r.image_count,
  noteCount: r.note_count,
});

const ideaImageView = (r: IdeaImageRow): IdeaImageView => ({
  id: r.id,
  contentType: r.content_type,
  size: r.size,
  width: r.width,
  height: r.height,
  caption: r.caption,
  position: r.position,
  createdAt: r.created_at,
});

const ideaNoteView = (r: IdeaNoteRow): IdeaNoteView => ({
  id: r.id,
  body: r.body,
  kind: r.kind,
  authorKind: r.author_kind,
  authorName: r.author_name,
  createdAt: r.created_at,
});

/** One idea with its pictures and thread: the reply of every idea route but the list and delete. */
export const ideaDetailView = (d: { row: IdeaRow; images: IdeaImageRow[]; notes: IdeaNoteRow[] }): IdeaDetail => ({
  idea: ideaView(d.row),
  images: d.images.map(ideaImageView),
  notes: d.notes.map(ideaNoteView),
});
