// What the footage job links send and receive (Dark Dream stills and takes made on Modal).
// Footage has no dashboard page yet: these are the replies the Modal job reads. Pure types.

export const FOOTAGE_KINDS = ["stills", "takes"] as const;
export type FootageKind = (typeof FOOTAGE_KINDS)[number];

export const FOOTAGE_STATUSES = ["queued", "running", "ready", "failed"] as const;
export type FootageStatus = (typeof FOOTAGE_STATUSES)[number];

/** One still (PNG) or clip (MP4) a job made. */
export interface FootageFile {
  name: string;
  size: number;
  contentType: string;
}

/** PUT /api/dl/footage/:job/:file */
export interface FootageUploadResponse extends FootageFile {
  ok: true;
}

/** POST /api/dl/footage/:job/done: ready when every expected file arrived, else failed. */
export interface FootageDoneResponse {
  ok: true;
  status: FootageStatus;
}
