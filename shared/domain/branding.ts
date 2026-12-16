// A project's public identity on social media: the channel name people see
// (which can differ from the project's internal name), handles, bio, logo and
// banners, colours and fonts. Pure data and functions, shared by the worker
// (storage, MCP) and the website (Branding tab).

export type BrandHandlePlatform = "youtube" | "tiktok" | "instagram" | "facebook" | "x";
export const BRAND_HANDLE_PLATFORMS: BrandHandlePlatform[] = ["youtube", "tiktok", "instagram", "facebook", "x"];
export const BRAND_HANDLE_LABELS: Record<BrandHandlePlatform, string> = {
  youtube: "YouTube",
  tiktok: "TikTok",
  instagram: "Instagram",
  facebook: "Facebook",
  x: "X",
};

export type BrandFileKind = "logo" | "avatar" | "banner" | "other";
export const BRAND_FILE_KINDS: BrandFileKind[] = ["logo", "avatar", "banner", "other"];
export const BRAND_FILE_LABELS: Record<BrandFileKind, string> = { logo: "Logo", avatar: "Profile picture", banner: "Banner / cover", other: "Other" };

export interface BrandFile {
  id: string;
  kind: BrandFileKind;
  label: string; // e.g. "YouTube banner 2560×1440"
  key: string; // R2 key assets/<sha256>.<ext>; empty while a Claude upload is pending
  contentType: string;
  size: number;
  addedAt: string;
}

export interface BrandColor {
  name: string;
  hex: string;
}

export interface BrandFont {
  name: string;
  use: string; // what it is used for, e.g. "logo wordmark"
}

export interface Branding {
  channelName: string;
  tagline: string;
  bio: string; // the short profile bio (TikTok 80, Instagram 150 characters)
  description: string; // the long channel description (YouTube, Facebook)
  handles: Partial<Record<BrandHandlePlatform, string>>;
  logoConcept: string; // what the logo is, why, and how to use it
  colors: BrandColor[];
  fonts: BrandFont[];
  files: BrandFile[];
  notes: string;
}

export const emptyBranding = (): Branding => ({
  channelName: "",
  tagline: "",
  bio: "",
  description: "",
  handles: {},
  logoConcept: "",
  colors: [],
  fonts: [],
  files: [],
  notes: "",
});

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : undefined);
const FILE_KEY = /^assets\/[a-f0-9]{64}\.(png|jpg|webp|gif|svg)$/;

export const normalizeHandle = (v: string) =>
  v
    .trim()
    .replace(/^https?:\/\/(www\.)?[^/]+\/(@)?/i, "")
    .replace(/^@+/, "")
    .replace(/[/?#].*$/, "")
    .replace(/\s+/g, "")
    .slice(0, 60);

function normalizeFiles(v: unknown, base: BrandFile[]): BrandFile[] {
  if (!Array.isArray(v)) return base;
  const out: BrandFile[] = [];
  for (const f of v) {
    if (!f || typeof f !== "object") continue;
    const r = f as Record<string, unknown>;
    const id = str(r.id, 40);
    const key = str(r.key, 120) ?? "";
    if (!id || (key && !FILE_KEY.test(key))) continue;
    out.push({
      id,
      kind: BRAND_FILE_KINDS.includes(r.kind as BrandFileKind) ? (r.kind as BrandFileKind) : "other",
      label: str(r.label, 120) ?? "",
      key,
      contentType: str(r.contentType, 40) ?? "",
      size: typeof r.size === "number" && Number.isFinite(r.size) ? Math.max(0, Math.round(r.size)) : 0,
      addedAt: str(r.addedAt, 40) ?? "",
    });
  }
  return out.slice(0, 30);
}

// Only the keys present in `input` change; handles merge per platform (an
// empty string clears one).
export function normalizeBranding(input: unknown, base: Branding = emptyBranding()): Branding {
  const src = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const handles = { ...base.handles };
  if (src.handles && typeof src.handles === "object") {
    for (const p of BRAND_HANDLE_PLATFORMS) {
      const h = (src.handles as Record<string, unknown>)[p];
      if (typeof h !== "string") continue;
      const clean = normalizeHandle(h);
      if (clean) handles[p] = clean;
      else delete handles[p];
    }
  }
  const colors = Array.isArray(src.colors)
    ? src.colors
        .map((c) =>
          c && typeof c === "object" ? { name: str((c as BrandColor).name, 40) ?? "", hex: (str((c as BrandColor).hex, 9) ?? "").toLowerCase() } : null,
        )
        .filter((c): c is BrandColor => !!c && /^#[0-9a-f]{6}$/.test(c.hex))
        .slice(0, 12)
    : base.colors;
  const fonts = Array.isArray(src.fonts)
    ? src.fonts
        .map((f) => (f && typeof f === "object" ? { name: str((f as BrandFont).name, 60) ?? "", use: str((f as BrandFont).use, 120) ?? "" } : null))
        .filter((f): f is BrandFont => !!f && !!f.name)
        .slice(0, 6)
    : base.fonts;
  return {
    channelName: str(src.channelName, 80) ?? base.channelName,
    tagline: str(src.tagline, 140) ?? base.tagline,
    bio: str(src.bio, 300) ?? base.bio,
    description: str(src.description, 2000) ?? base.description,
    handles,
    logoConcept: str(src.logoConcept, 1200) ?? base.logoConcept,
    colors,
    fonts,
    files: normalizeFiles(src.files, base.files),
    notes: str(src.notes, 2000) ?? base.notes,
  };
}

// Where a handle opens, for links and for checking it is free.
export function handleUrl(p: BrandHandlePlatform, handle: string): string {
  const h = encodeURIComponent(handle);
  switch (p) {
    case "youtube":
      return `https://www.youtube.com/@${h}`;
    case "tiktok":
      return `https://www.tiktok.com/@${h}`;
    case "instagram":
      return `https://www.instagram.com/${h}`;
    case "facebook":
      return `https://www.facebook.com/${h}`;
    case "x":
      return `https://x.com/${h}`;
  }
}

// The platforms' own limits, so the tab and Claude can warn early.
export const BIO_LIMITS: { platform: string; chars: number }[] = [
  { platform: "TikTok", chars: 80 },
  { platform: "Instagram", chars: 150 },
  { platform: "X", chars: 160 },
];

export const BRAND_FILE_SIZES: { label: string; size: string; note: string }[] = [
  { label: "Profile picture", size: "1080×1080", note: "Shown as a circle on every platform; keep the mark inside the circle and readable at 48 px." },
  { label: "YouTube banner", size: "2560×1440", note: "Only the middle 1546×423 shows on every device; keep text and logo inside it." },
  { label: "Facebook cover", size: "1640×624", note: "Phones crop the sides; keep the middle clear." },
  { label: "X header", size: "1500×500", note: "The profile picture covers the lower left." },
];

// A short markdown block for get_project and the production brief.
export function brandingMarkdown(b: Branding, fileUrl?: (f: BrandFile) => string): string {
  const lines: string[] = [];
  lines.push(`- Channel name (what viewers see): ${b.channelName || "_not set_"}`);
  if (b.tagline) lines.push(`- Tagline: ${b.tagline}`);
  const handles = BRAND_HANDLE_PLATFORMS.filter((p) => b.handles[p]).map((p) => `${BRAND_HANDLE_LABELS[p]} @${b.handles[p]}`);
  lines.push(`- Handles: ${handles.length ? handles.join(", ") : "_none yet_"}`);
  if (b.colors.length) lines.push(`- Colours: ${b.colors.map((c) => `${c.name ? c.name + " " : ""}${c.hex}`).join(", ")}`);
  if (b.fonts.length) lines.push(`- Fonts: ${b.fonts.map((f) => `${f.name}${f.use ? ` (${f.use})` : ""}`).join(", ")}`);
  const files = b.files.filter((f) => f.key);
  if (files.length)
    lines.push(
      `- Files: ${files.map((f) => `${BRAND_FILE_LABELS[f.kind]}${f.label ? ` "${f.label}"` : ""} (\`${f.id}\`${fileUrl ? `, ${fileUrl(f)}` : ""})`).join("; ")}`,
    );
  const pending = b.files.filter((f) => !f.key).length;
  if (pending) lines.push(`- ${pending} file upload${pending === 1 ? "" : "s"} started but not finished`);
  const out = [lines.join("\n")];
  if (b.bio) out.push(`**Bio:**\n\n${b.bio}`);
  if (b.description) out.push(`**Channel description:**\n\n${b.description}`);
  if (b.logoConcept) out.push(`**Logo:**\n\n${b.logoConcept}`);
  if (b.notes) out.push(`**Notes:**\n\n${b.notes}`);
  return out.join("\n\n");
}
