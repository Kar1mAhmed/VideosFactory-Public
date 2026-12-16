// Branding DATA: values that belong to a channel's brand, not to the dashboard's design.

/** The colour a new brand colour starts from. */
export const NEW_BRAND_COLOR = "#111111";

/** How many colours and fonts a brand keeps at most. */
export const MAX_BRAND_COLORS = 12;
export const MAX_BRAND_FONTS = 6;

/** A file id in the same shape as the Worker's (bf_ and 16 characters). */
export const newBrandFileId = () => `bf_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
