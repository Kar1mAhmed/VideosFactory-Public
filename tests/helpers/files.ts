// Small real files for upload tests, and a way to pull the signed links out of a tool's reply.
import { ORIGIN } from "./http";

const fromBase64 = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

/** A 1×1 PNG. */
export const PNG_1PX_BASE64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
export const pngBytes = (): Uint8Array => fromBase64(PNG_1PX_BASE64);

/** A few bytes that start like an MP3 (ID3 header); the Worker checks the content type, not the audio. */
export const mp3Bytes = (): Uint8Array => new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x0a, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

/** Every link to this Worker in a text (curl commands in a tool reply), as paths with their query. */
export function linksIn(text: string): string[] {
  const escaped = ORIGIN.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return [...text.matchAll(new RegExp(`${escaped}(/[^"\\s\`)]+)`, "g"))].map((m) => m[1]);
}
