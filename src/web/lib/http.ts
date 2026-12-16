// The client for the dashboard's own API (/api). Feature api.ts files build on `request` (JSON) and
// `sendFile` (a file's bytes as the body); both turn a failure into an ApiError with the server's
// message. A 401 outside /auth fires `vf:signed-out`, which the AuthProvider and the query cache
// listen to. The asset store (/assets) is used by several features, so its two calls live here.
import type { AssetUploadView } from "../../../shared/contracts/assets";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export const SIGNED_OUT_EVENT = "vf:signed-out";

const OFFLINE = "Could not reach the server. Check your connection and try again.";

/** Sends one request and reads the JSON answer; `failed` words an error the server did not explain. */
async function send<T>(path: string, init: RequestInit, failed: (status: number) => string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { ...init, credentials: "same-origin" });
  } catch {
    throw new ApiError(0, OFFLINE);
  }
  const data: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith("/auth/")) window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
    const message = (data as { error?: unknown }).error;
    throw new ApiError(res.status, typeof message === "string" && message ? message : failed(res.status));
  }
  return data as T;
}

/** A JSON request to the API. */
export function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
  return send<T>(
    path,
    {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    (status) => `Request failed (${status}).`,
  );
}

export interface SendFileOptions {
  /** The Content-Type when the browser does not know the file's type. */
  fallbackType?: string;
  /** Extra headers (the file name, for an endpoint that keeps it). */
  headers?: Record<string, string>;
}

/**
 * POSTs a file's bytes as the request body and reads the JSON answer. An error names the file, so a
 * batch upload says which one failed.
 */
export async function sendFile<T>(path: string, file: File, options: SendFileOptions = {}): Promise<T> {
  try {
    return await send<T>(
      path,
      { method: "POST", headers: { "content-type": file.type || options.fallbackType || "application/octet-stream", ...options.headers }, body: file },
      () => "Upload failed.",
    );
  } catch (error) {
    if (error instanceof ApiError && error.status !== 0) throw new ApiError(error.status, `${file.name}: ${error.message}`);
    throw error;
  }
}

/** Stores an image in the asset store (logos, banners, style frames) and returns its key. */
export const uploadAsset = (file: File) => sendFile<AssetUploadView>("/assets", file, { headers: { "x-filename": encodeURIComponent(file.name) } });

/** The URL that serves a stored asset (an R2 key such as `assets/abc.png`). */
export const assetUrl = (key: string) => `/api/${key}`;

/** The message to show a person for any thrown value. */
export const errorMessage = (error: unknown, fallback = "Something went wrong.") => (error instanceof Error && error.message ? error.message : fallback);
