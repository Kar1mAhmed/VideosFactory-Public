// The pure rule of assets: which image types may be uploaded, and the extension each is kept under.
import { fail } from "../../platform/errors";
import { IMAGE_TYPES } from "../../platform/storage";

/** The file extension an asset of this type is kept under, or a 415 naming the accepted types. */
export function assetExtension(contentType: string): string {
  const ext = IMAGE_TYPES[contentType];
  if (!ext) throw fail(415, "Upload a PNG, JPG, WebP, GIF or SVG image.");
  return ext;
}
