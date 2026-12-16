// The sound library's calls. The only place a /sounds URL is written on the web side.
// The list is paged, searched and sorted on the server (GET /sounds), so the page never holds the
// whole library.
import type { OkResponse } from "../../../../shared/contracts/common";
import type { SoundInput, SoundKind, SoundListResponse, SoundListSort, SoundResponse, StoredAudio } from "../../../../shared/contracts/sounds";
import { request, sendFile } from "../../lib/http";

/** Prefix of every sounds query key: invalidate it after a change. */
export const SOUNDS_KEY = "/sounds";

export interface SoundListParams {
  kind: SoundKind;
  q: string;
  category: string;
  sort: SoundListSort;
  limit: number;
  offset: number;
}

const listPath = (p: SoundListParams) =>
  `/sounds?${new URLSearchParams({ kind: p.kind, q: p.q, category: p.category, sort: p.sort, limit: String(p.limit), offset: String(p.offset) })}`;

/** The query key of one page of the list (the API path it reads). */
export const soundsKey = listPath;
export const listSounds = (p: SoundListParams) => request<SoundListResponse>("GET", listPath(p));
/** One sound by id or slug, for a link to a sound that is not on the loaded page. */
export const soundKey = (id: string) => `/sounds/${encodeURIComponent(id)}`;
export const getSound = (id: string) => request<SoundResponse>("GET", soundKey(id));
export const createSound = (input: SoundInput) => request<SoundResponse>("POST", "/sounds", input);
export const saveSound = (id: string, input: SoundInput) => request<SoundResponse>("PATCH", `/sounds/${id}`, input);
export const removeSound = (id: string) => request<OkResponse>("DELETE", `/sounds/${id}`);

/** Stores an audio file under its hash; pass the key as `fileKey` to createSound. */
export const uploadSoundFile = (file: File) => sendFile<StoredAudio>("/sounds/upload", file, { fallbackType: "audio/mpeg" });

/** The audio file; `download` makes the browser save it. */
export const soundFileUrl = (id: string, download = false) => `/api/sounds/${id}/file${download ? "?download=1" : ""}`;
