// Every idea picture a person uploads is optimised here, in the browser, before it is sent: its
// longest side is brought down to IMAGE_MAX_SIDE and it is encoded again, so storage does not fill
// with camera-size files. Nothing else changes: no crop, no colour change. The server refuses a file over
// MAX_IMAGE; both limits come from shared/contracts/images.ts, which the Worker reads too.
//
// A JPG stays a JPG. A PNG or WebP becomes a WebP, which keeps transparency. An SVG, and a file
// that is already small enough, is sent as it is.
import { IMAGE_MAX_SIDE as MAX_SIDE } from "../../../../shared/contracts/images";

const KEEP_BELOW = 1024 * 1024; // within MAX_SIDE and under this: encoding again would only lose quality

/** A picture's size in pixels, or null when the browser cannot read it (an SVG without a size). */
export const imageSize = (file: File) =>
  new Promise<{ width: number; height: number } | null>((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    const done = (size: { width: number; height: number } | null) => {
      URL.revokeObjectURL(url);
      resolve(size);
    };
    img.onload = () => done(img.naturalWidth ? { width: img.naturalWidth, height: img.naturalHeight } : null);
    img.onerror = () => done(null);
    img.src = url;
  });

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

export async function shrinkImage(file: File): Promise<File> {
  const type = file.type.toLowerCase();
  if (!["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(type)) return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file; // not readable here: let the server decide
  }
  try {
    const longest = Math.max(bitmap.width, bitmap.height);
    if (longest <= MAX_SIDE && file.size <= KEEP_BELOW) return file;
    const scale = Math.min(1, MAX_SIDE / longest);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const jpeg = type === "image/jpeg" || type === "image/jpg";
    const want = jpeg ? "image/jpeg" : "image/webp";
    const blob = await toBlob(canvas, want, jpeg ? 0.85 : 0.9);
    // A browser that cannot write WebP hands back a PNG; keep the smaller of the two files.
    if (!blob || blob.size >= file.size) return file;
    const ext = blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : "jpg";
    return new File([blob], file.name.replace(/\.[a-z0-9]+$/i, "") + "." + ext, { type: blob.type });
  } finally {
    bitmap.close();
  }
}
