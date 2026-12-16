// What the ideas API sends and receives: the ideas board (reels someone saw and wants the team
// to make something like later), with pictures and a thread of notes. Pure types and
// constants; the Worker builds these in features/ideas/ideas.view.ts.

export const IDEA_STATUSES = ["open", "in_progress", "done", "dropped"] as const;
export type IdeaStatus = (typeof IDEA_STATUSES)[number];

/** What POST /api/ideas/:ref/status can do to an idea. */
export const IDEA_ACTIONS = ["claim", "release", "done", "drop", "reopen"] as const;
export type IdeaAction = (typeof IDEA_ACTIONS)[number];

/** An idea holds at most this many pictures. */
export const MAX_IDEA_IMAGES = 8;

export interface IdeaView {
  id: string;
  number: number;
  title: string;
  description: string;
  url: string;
  /** youtube, instagram, tiktok, facebook, x, web, or "" without a link. */
  platform: string;
  tags: string[];
  status: IdeaStatus;
  coverId: string | null;
  assigneeId: string | null;
  assigneeName: string | null;
  claimedAt: string | null;
  result: string;
  dropReason: string;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  imageCount: number;
  noteCount: number;
}

export interface IdeaImageView {
  id: string;
  contentType: string;
  size: number;
  width: number | null;
  height: number | null;
  caption: string;
  position: number;
  createdAt: string;
}

/** A note in an idea's thread. kind "event" is a status change written by the server. */
export interface IdeaNoteView {
  id: string;
  body: string;
  kind: "note" | "event";
  authorKind: string;
  authorName: string;
  createdAt: string;
}

/** One idea with its pictures and thread: the reply of every idea route but the list and delete. */
export interface IdeaDetail {
  idea: IdeaView;
  images: IdeaImageView[];
  notes: IdeaNoteView[];
}

/** A picture uploaded with POST /api/images/upload, attached by its key. */
export interface IdeaImageInput {
  key: string;
  width?: number;
  height?: number;
  caption?: string;
  cover?: boolean;
}

/** POST /api/ideas */
export interface IdeaCreateInput {
  title: string;
  url?: string;
  description?: string;
  tags?: string[];
  images?: IdeaImageInput[];
}

/** PATCH /api/ideas/:ref. Only what is sent changes. */
export interface IdeaUpdateInput {
  title?: string;
  url?: string;
  description?: string;
  tags?: string[];
  result?: string;
  coverId?: string;
}

/** POST /api/ideas/:ref/status. `takeOver` lets an admin claim an idea someone else has. */
export interface IdeaStatusInput {
  action: IdeaAction;
  takeOver?: boolean;
  reason?: string;
  result?: string;
  note?: string;
}

/** POST /api/ideas/:ref/notes */
export interface IdeaNoteInput {
  body: string;
}

/** GET /api/ideas */
export interface IdeaListResponse {
  ideas: IdeaView[];
}

/** PUT /api/dl/ideas/:id (the signed upload link): the idea's number and the new picture's id. */
export interface IdeaUploadResponse {
  ok: true;
  idea: number;
  image: string;
}
