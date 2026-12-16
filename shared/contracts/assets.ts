// What the asset upload (POST /api/assets) answers. Assets are images kept in R2 under the
// hash of their content and served from /api/assets/<file>. Pure types and constants, shared
// by the Worker and the web.

/** The largest image the dashboard accepts as an asset. */
export const MAX_ASSET_BYTES = 5 * 1024 * 1024;

/** POST /api/assets (the body is the image itself, its type in Content-Type). */
export interface AssetUploadView {
  /** assets/<sha256>.<extension>: the same file uploaded twice gets the same key. */
  key: string;
  contentType: string;
  size: number;
}
