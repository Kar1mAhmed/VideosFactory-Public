// Requests to the Worker under test, through its real fetch handler (the same isolate as the tests).
import { SELF } from "cloudflare:test";

export const ORIGIN = "https://videos.test";

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
export type JsonObject = { [key: string]: JsonValue };

export interface ApiOptions {
  cookie?: string;
  /** A plain value is sent as JSON; bytes and FormData are sent as they are. */
  body?: unknown;
  headers?: Record<string, string>;
  /** Sends an Origin header (the browser does on cross-site writes). */
  origin?: string;
  /** Do not follow redirects (default: not followed, so 302s are visible). */
  redirect?: "manual" | "follow";
}

export interface ApiResult {
  status: number;
  headers: Headers;
  /** The parsed body when it is JSON, else null. */
  json: JsonObject | null;
  /** The raw body text. */
  text: string;
  /** The raw body bytes. */
  bytes: Uint8Array;
}

function encodeBody(body: unknown, headers: Headers): BodyInit | undefined {
  if (body === undefined) return undefined;
  if (body instanceof ArrayBuffer || body instanceof Uint8Array || body instanceof FormData || typeof body === "string") return body;
  if (!headers.has("content-type")) headers.set("content-type", "application/json");
  return JSON.stringify(body);
}

/** Calls the Worker. `path` starts with "/" (e.g. "/api/projects"). */
export async function api(method: string, path: string, options: ApiOptions = {}): Promise<ApiResult> {
  const headers = new Headers(options.headers);
  if (options.cookie) headers.set("cookie", options.cookie);
  if (options.origin) headers.set("origin", options.origin);
  const res = await SELF.fetch(`${ORIGIN}${path}`, { method, headers, body: encodeBody(options.body, headers), redirect: options.redirect ?? "manual" });
  const bytes = new Uint8Array(await res.arrayBuffer());
  const text = new TextDecoder().decode(bytes);
  let json: JsonObject | null = null;
  if ((res.headers.get("content-type") ?? "").includes("application/json")) {
    try {
      json = JSON.parse(text) as JsonObject;
    } catch {
      json = null;
    }
  }
  return { status: res.status, headers: res.headers, json, text, bytes };
}

/** Like `api`, but fails the test unless the status is 200, and returns the JSON body. */
export async function apiOk(method: string, path: string, options: ApiOptions = {}): Promise<JsonObject> {
  const res = await api(method, path, options);
  if (res.status !== 200 || !res.json) throw new Error(`${method} ${path} returned ${res.status}: ${res.text.slice(0, 500)}`);
  return res.json;
}

/** The `name=value` part of a Set-Cookie header, ready to send back as a Cookie header. */
export function cookieFrom(headers: Headers, name = "vf_session"): string {
  const raw = headers.get("set-cookie") ?? "";
  const match = raw
    .split(/,(?=\s*\w+=)/)
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${name}=`));
  if (!match) throw new Error(`No ${name} cookie in: ${raw}`);
  return match.split(";")[0];
}

/** Narrowing helpers for JSON bodies, so tests read fields without casts. */
export function obj(value: JsonValue | undefined): JsonObject {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`Expected an object, got ${JSON.stringify(value)}`);
  return value;
}
export function arr(value: JsonValue | undefined): JsonValue[] {
  if (!Array.isArray(value)) throw new Error(`Expected an array, got ${JSON.stringify(value)}`);
  return value;
}
export function str(value: JsonValue | undefined): string {
  if (typeof value !== "string") throw new Error(`Expected a string, got ${JSON.stringify(value)}`);
  return value;
}
