// The style package: the single definition used by the dashboard editor, the live
// preview, the API, the seed library and the Claude brief. Add a field here (type,
// default, editor group) and it shows up everywhere.

export const STYLE_SCHEMA_VERSION = 1;

export type PaletteRole =
  | "ground" // full-frame background
  | "surface" // secondary planes, panels, large shapes
  | "ink" // text and outlines
  | "accent" // the one colour that carries emphasis
  | "accent2" // second emphasis colour, used sparingly
  | "support" // extra scene colours
  | "highlight"; // light, glow, sparkle

export const PALETTE_ROLES: { value: PaletteRole; label: string; help: string }[] = [
  { value: "ground", label: "Ground", help: "Full-frame background" },
  { value: "surface", label: "Surface", help: "Panels and large shapes" },
  { value: "ink", label: "Ink", help: "Text and outlines" },
  { value: "accent", label: "Accent", help: "The one emphasis colour" },
  { value: "accent2", label: "Second accent", help: "Used sparingly" },
  { value: "support", label: "Support", help: "Extra scene colours" },
  { value: "highlight", label: "Highlight", help: "Light, glow, sparkle" },
];

export interface PaletteColor {
  id: string;
  role: PaletteRole;
  name: string;
  hex: string;
  usage: string;
}

export interface FontSpec {
  family: string; // a Google Fonts family name
  weight: number;
  transform: "none" | "uppercase";
}

export interface StyleTokens {
  schema: number;
  identity: {
    tagline: string;
    bestFor: string[];
    avoidFor: string[];
    keywords: string[];
  };
  palette: PaletteColor[];
  typography: {
    latin: { display: FontSpec; body: FontSpec };
    arabic: { display: FontSpec; body: FontSpec };
    notes: string;
  };
  rendering: {
    technique: string; // see TECHNIQUES
    method: string; // how things are drawn, in one or two sentences
    depth: "flat" | "layered" | "parallax" | "isometric";
    fill: "flat" | "gradient" | "textured" | "none";
    corners: "sharp" | "soft" | "round";
    outline: { mode: "none" | "uniform" | "variable"; width: number; color: PaletteRole };
    shadow: { mode: "none" | "drop" | "long" | "contact"; opacity: number; offset: number };
    texture: { mode: "none" | "grain" | "paper" | "halftone" | "grid"; amount: number };
    glow: boolean;
  };
  captions: {
    position: "upper" | "center" | "lower";
    case: "sentence" | "upper";
    reveal: "word" | "line" | "pop";
    highlight: "accent-word" | "box" | "none";
    background: "none" | "box" | "torn-paper" | "bar";
  };
  motion: {
    pace: "calm" | "steady" | "fast" | "frantic";
    camera: "continuous-world" | "cuts" | "locked";
    easing: "ease-out-strong" | "squash-stretch" | "mechanical";
    squashStretch: number; // 0 none … 1 very rubbery
    shotLengthSec: number; // typical seconds per shot
    transitions: string[];
  };
  characters: {
    use: "none" | "occasional" | "central";
    build: string; // how a character is constructed
    proportions: string;
    face: string;
  };
  sound: {
    musicMood: string;
    instruments: string[];
    sfxKit: string;
    // Optional override: this style's music level under the voice (negative dB). null = use the
    // default in the Sound design skill. Only styles that need a different level set it.
    musicUnderVoiceDb: number | null;
  };
  // How real images (photographs and logos from the image library) are blended into this style.
  photo: {
    use: "welcome" | "sparing" | "never";
    treatment: string; // the full treatment: what the style does to a photograph so it belongs in the frame
    light: string; // the eased treatment, for when the viewer must see the real thing clearly
    frame: string; // how the image sits in the scene: taped print, cut-out, plate, inset
    logos: string; // how a company logo is shown
    textures: string[]; // slugs of image-library textures this style lays over an image
    credit: string; // where a credit line goes
  };
  format: { aspect: "9:16" | "16:9" | "1:1"; fps: number };
  // The AI label (docs/platforms/FRAMEWORK.md, "Labelled"). realistic: the style uses real photos
  // or video, AI-generated footage or people, or a realistic or cloned voice. Then every video in
  // it is posted with the platforms' AI label on, and the gate says so.
  disclosure: { realistic: boolean };
}

export interface StyleDoc {
  id: string; // "guide", "characters", "motion", "sound" or any custom id
  title: string;
  body: string; // markdown
}

export type AssetKind = "example" | "reference" | "character" | "texture";
export const ASSET_KINDS: { value: AssetKind; label: string }[] = [
  { value: "example", label: "Example frame" },
  { value: "reference", label: "Reference" },
  { value: "character", label: "Character sheet" },
  { value: "texture", label: "Texture" },
];

export interface StyleAsset {
  id: string;
  kind: AssetKind;
  key: string; // R2 object key
  contentType: string;
  size: number;
  caption: string; // what this image shows and why it matters
}

/**
 * A library style is ready, so a project can pick it or it can be published, only once it has at
 * least this many example frames: real pictures of the style, never a drawn stand-in.
 */
export const MIN_EXAMPLE_FRAMES = 3;

/** How many example frames a style's assets hold. */
export const exampleFrameCount = (assets: readonly StyleAsset[]): number => assets.filter((a) => a.kind === "example").length;

export type ComponentKind = "character" | "set" | "prop" | "camera" | "type" | "effect" | "audio";
export const COMPONENT_KINDS: ComponentKind[] = ["character", "set", "prop", "camera", "type", "effect", "audio"];

export interface StyleComponent {
  id: string;
  kind: ComponentKind;
  name: string;
  path: string; // where the code lives in the renderer repo
  notes: string;
}

export interface StylePackage {
  tokens: StyleTokens;
  docs: StyleDoc[];
  assets: StyleAsset[];
  components: StyleComponent[];
}

export const CORE_DOCS: { id: string; title: string; hint: string }[] = [
  { id: "guide", title: "Art direction", hint: "The idea, how things are drawn, what is never allowed." },
  { id: "characters", title: "Characters", hint: "Construction, proportions, expressions, poses." },
  { id: "motion", title: "Motion", hint: "Camera, transitions, pacing, what differs from the global rules." },
  { id: "sound", title: "Sound", hint: "Music mood, instruments, the sound-effect kit." },
];

export const TECHNIQUES: { value: string; label: string }[] = [
  { value: "flat-vector", label: "Flat vector" },
  { value: "paper-cutout", label: "Paper cut-out" },
  { value: "isometric", label: "Isometric" },
  { value: "line-art", label: "Line art" },
  { value: "kinetic-type", label: "Kinetic type" },
  { value: "editorial", label: "Editorial / Swiss" },
  { value: "cinematic", label: "Cinematic depth" },
  { value: "neon", label: "Neon line" },
  { value: "clay", label: "Soft clay" },
  { value: "comic", label: "Comic ink" },
  { value: "print", label: "Riso / print" },
  { value: "shadow-puppet", label: "Shadow puppet" },
  { value: "wall-painting", label: "Wall painting" },
  { value: "applique", label: "Fabric appliqué" },
  { value: "chalk", label: "Chalk" },
  { value: "cartography", label: "Map / cartography" },
  { value: "sticker", label: "Sticker" },
  { value: "ink-wash", label: "Ink wash" },
  { value: "painted-poster", label: "Painted poster" },
];

export function defaultTokens(): StyleTokens {
  return {
    schema: STYLE_SCHEMA_VERSION,
    identity: { tagline: "", bestFor: [], avoidFor: [], keywords: [] },
    palette: [
      { id: "ground", role: "ground", name: "Ground", hex: "#F4F1EA", usage: "Background" },
      { id: "surface", role: "surface", name: "Surface", hex: "#DDD8CC", usage: "Large shapes" },
      { id: "ink", role: "ink", name: "Ink", hex: "#16161A", usage: "Text and outlines" },
      { id: "accent", role: "accent", name: "Accent", hex: "#E8453C", usage: "Emphasis" },
      { id: "support", role: "support", name: "Support", hex: "#2F5BEA", usage: "Scene colour" },
    ],
    typography: {
      latin: {
        display: { family: "Bricolage Grotesque", weight: 800, transform: "none" },
        body: { family: "DM Sans", weight: 500, transform: "none" },
      },
      arabic: {
        display: { family: "Lemonada", weight: 700, transform: "none" },
        body: { family: "IBM Plex Sans Arabic", weight: 500, transform: "none" },
      },
      notes: "",
    },
    rendering: {
      technique: "flat-vector",
      method: "",
      depth: "layered",
      fill: "flat",
      corners: "soft",
      outline: { mode: "none", width: 0, color: "ink" },
      shadow: { mode: "none", opacity: 0.25, offset: 12 },
      texture: { mode: "none", amount: 0.2 },
      glow: false,
    },
    captions: { position: "lower", case: "sentence", reveal: "word", highlight: "accent-word", background: "none" },
    motion: {
      pace: "fast",
      camera: "cuts",
      easing: "ease-out-strong",
      squashStretch: 0,
      shotLengthSec: 3,
      transitions: [],
    },
    characters: { use: "occasional", build: "", proportions: "", face: "" },
    sound: { musicMood: "", instruments: [], sfxKit: "", musicUnderVoiceDb: null },
    photo: { use: "welcome", treatment: "", light: "", frame: "", logos: "", textures: [], credit: "" },
    format: { aspect: "9:16", fps: 30 },
    disclosure: { realistic: false },
  };
}

export function defaultPackage(): StylePackage {
  return {
    tokens: defaultTokens(),
    docs: CORE_DOCS.map((d) => ({ id: d.id, title: d.title, body: "" })),
    assets: [],
    components: [],
  };
}

// ---------- editor schema: the forms are generated from this ----------

export type Field =
  | { path: string; label: string; type: "text" | "textarea" | "toggle" | "tags" | "font-family"; help?: string }
  | { path: string; label: string; type: "select"; options: { value: string; label: string }[]; help?: string }
  | { path: string; label: string; type: "number"; min: number; max: number; step: number; unit?: string; help?: string; optional?: string };

export interface FieldGroup {
  id: string;
  title: string;
  description: string;
  fields: Field[];
}

const opts = (...values: string[]) => values.map((v) => ({ value: v, label: v.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()) }));
const roleOpts = PALETTE_ROLES.map((r) => ({ value: r.value, label: r.label }));
const weightOpts = [300, 400, 500, 600, 700, 800, 900].map((w) => ({ value: String(w), label: String(w) }));
const fontFields = (base: string, label: string): Field[] => [
  { path: `${base}.family`, label: `${label} font`, type: "font-family", help: "A Google Fonts family name" },
  { path: `${base}.weight`, label: `${label} weight`, type: "select", options: weightOpts },
  { path: `${base}.transform`, label: `${label} case`, type: "select", options: opts("none", "uppercase") },
];

export const STYLE_GROUPS: FieldGroup[] = [
  {
    id: "identity",
    title: "Identity",
    description: "What this style is for, in words Claude can match a topic against.",
    fields: [
      { path: "identity.tagline", label: "Tagline", type: "text", help: "One line that sums up the look" },
      { path: "identity.bestFor", label: "Best for", type: "tags", help: "Topics and formats this style suits" },
      { path: "identity.avoidFor", label: "Avoid for", type: "tags" },
      { path: "identity.keywords", label: "Keywords", type: "tags" },
    ],
  },
  {
    id: "typography",
    title: "Typography",
    description: "Fonts for Latin and Arabic text. Only these families may appear in a video.",
    fields: [
      ...fontFields("typography.latin.display", "Latin headline"),
      ...fontFields("typography.latin.body", "Latin body"),
      ...fontFields("typography.arabic.display", "Arabic headline"),
      ...fontFields("typography.arabic.body", "Arabic body"),
      { path: "typography.notes", label: "Type rules", type: "textarea", help: "Sizes, stacking, what never to do" },
    ],
  },
  {
    id: "rendering",
    title: "Drawing method",
    description: "How every object on screen is built. This is what makes two videos look like the same hand made them.",
    fields: [
      { path: "rendering.technique", label: "Technique", type: "select", options: TECHNIQUES },
      { path: "rendering.method", label: "How things are drawn", type: "textarea" },
      { path: "rendering.depth", label: "Depth", type: "select", options: opts("flat", "layered", "parallax", "isometric") },
      { path: "rendering.fill", label: "Fill", type: "select", options: opts("flat", "gradient", "textured", "none") },
      { path: "rendering.corners", label: "Corners", type: "select", options: opts("sharp", "soft", "round") },
      { path: "rendering.outline.mode", label: "Outline", type: "select", options: opts("none", "uniform", "variable") },
      { path: "rendering.outline.width", label: "Outline width", type: "number", min: 0, max: 16, step: 1, unit: "px" },
      { path: "rendering.outline.color", label: "Outline colour", type: "select", options: roleOpts },
      { path: "rendering.shadow.mode", label: "Shadow", type: "select", options: opts("none", "drop", "long", "contact") },
      { path: "rendering.shadow.opacity", label: "Shadow strength", type: "number", min: 0, max: 1, step: 0.05 },
      { path: "rendering.shadow.offset", label: "Shadow offset", type: "number", min: 0, max: 60, step: 2, unit: "px" },
      { path: "rendering.texture.mode", label: "Texture", type: "select", options: opts("none", "grain", "paper", "halftone", "grid") },
      { path: "rendering.texture.amount", label: "Texture amount", type: "number", min: 0, max: 1, step: 0.05 },
      { path: "rendering.glow", label: "Glow on accents", type: "toggle" },
    ],
  },
  {
    id: "captions",
    title: "Captions",
    description: "How on-screen words look and arrive.",
    fields: [
      { path: "captions.position", label: "Position", type: "select", options: opts("upper", "center", "lower") },
      { path: "captions.case", label: "Case", type: "select", options: opts("sentence", "upper") },
      { path: "captions.reveal", label: "Reveal", type: "select", options: opts("word", "line", "pop") },
      { path: "captions.highlight", label: "Highlight", type: "select", options: opts("accent-word", "box", "none") },
      { path: "captions.background", label: "Background", type: "select", options: opts("none", "box", "torn-paper", "bar") },
    ],
  },
  {
    id: "motion",
    title: "Motion",
    description: "Pace and camera. The long-form rules live in the Motion guide.",
    fields: [
      { path: "motion.pace", label: "Pace", type: "select", options: opts("calm", "steady", "fast", "frantic") },
      { path: "motion.camera", label: "Camera", type: "select", options: opts("continuous-world", "cuts", "locked") },
      { path: "motion.easing", label: "Easing", type: "select", options: opts("ease-out-strong", "squash-stretch", "mechanical") },
      { path: "motion.squashStretch", label: "Squash and stretch", type: "number", min: 0, max: 1, step: 0.05 },
      { path: "motion.shotLengthSec", label: "Typical shot length", type: "number", min: 0.5, max: 10, step: 0.5, unit: "s" },
      { path: "motion.transitions", label: "Transitions", type: "tags" },
    ],
  },
  {
    id: "characters",
    title: "Characters",
    description: "Whether people and animals appear, and how they are built.",
    fields: [
      { path: "characters.use", label: "Use", type: "select", options: opts("none", "occasional", "central") },
      { path: "characters.build", label: "Construction", type: "textarea" },
      { path: "characters.proportions", label: "Proportions", type: "text" },
      { path: "characters.face", label: "Faces", type: "text" },
    ],
  },
  {
    id: "sound",
    title: "Sound",
    description: "The audio identity that goes with the look.",
    fields: [
      { path: "sound.musicMood", label: "Music mood", type: "text" },
      { path: "sound.instruments", label: "Instruments", type: "tags" },
      { path: "sound.sfxKit", label: "Sound-effect kit", type: "text" },
      {
        path: "sound.musicUnderVoiceDb",
        label: "Music under voice",
        type: "number",
        min: -40,
        max: -6,
        step: 1,
        unit: "dB",
        optional: "Use the Sound design default",
        help: "Set it only when this style needs a different music level from the global Sound design skill. It then overrides that skill for every project using this style.",
      },
    ],
  },
  {
    id: "photo",
    title: "Photographs",
    description:
      "How real images (photographs and logos from the image library) are blended into this look. The library keeps originals; this is what the style does to them in a video.",
    fields: [
      {
        path: "photo.use",
        label: "Real images",
        type: "select",
        options: opts("welcome", "sparing", "never"),
        help: "Welcome: use one wherever the script calls for the real thing. Sparing: only when a drawing would not do. Never: this look cannot hold a photograph.",
      },
      {
        path: "photo.treatment",
        label: "Full treatment",
        type: "textarea",
        help: "What the style does to a photograph so it belongs in the frame: inks, halftone, tint, grain, edges.",
      },
      {
        path: "photo.light",
        label: "Light treatment",
        type: "textarea",
        help: "The eased version, for when the viewer must see the real thing clearly, such as the opening shot.",
      },
      {
        path: "photo.frame",
        label: "How it sits in the scene",
        type: "textarea",
        help: "A taped print, a scissor cut-out, a numbered plate, an inset on a map.",
      },
      {
        path: "photo.logos",
        label: "Logos",
        type: "textarea",
        help: "How a company logo is shown. A logo keeps its own shape and colours; say what it sits on.",
      },
      { path: "photo.textures", label: "Textures", type: "tags", help: "Slugs of image-library textures laid over an image in this style." },
      {
        path: "photo.credit",
        label: "Credit line",
        type: "text",
        help: "Where a credit goes when a licence asks for one: on screen (where, how small) or in the description.",
      },
    ],
  },
  {
    id: "disclosure",
    title: "AI label",
    description:
      "Whether videos in this style must carry the platforms' AI label. Realistic synthetic content that is not labelled loses reach and can be removed.",
    fields: [
      {
        path: "disclosure.realistic",
        label: "Realistic",
        type: "toggle",
        help: "On when the style uses real photos or video, AI-generated footage or people, or a realistic or cloned voice. Every video in it is then posted with the AI label on (YouTube, TikTok, Instagram, Facebook). Leave it off for drawn or animated motion graphics.",
      },
    ],
  },
  {
    id: "format",
    title: "Format",
    description: "Frame shape and rate.",
    fields: [
      { path: "format.aspect", label: "Aspect", type: "select", options: opts("9:16", "16:9", "1:1") },
      {
        path: "format.fps",
        label: "Frames per second",
        type: "select",
        options: [
          { value: "30", label: "30" },
          { value: "60", label: "60" },
        ],
      },
    ],
  },
];

// ---------- helpers ----------

export function getPath(obj: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), obj);
}

export function setPath<T>(obj: T, path: string, value: unknown): T {
  const keys = path.split(".");
  const out: Record<string, unknown> = { ...(obj as Record<string, unknown>) };
  let cur = out;
  for (let i = 0; i < keys.length - 1; i++) {
    const next = cur[keys[i]];
    cur[keys[i]] = next && typeof next === "object" && !Array.isArray(next) ? { ...(next as object) } : {};
    cur = cur[keys[i]] as Record<string, unknown>;
  }
  cur[keys[keys.length - 1]] = value;
  return out as T;
}

const HEX = /^#[0-9a-fA-F]{6}$/;
const str = (v: unknown, max: number, fallback = "") => (typeof v === "string" ? v.slice(0, max) : fallback);
const strList = (v: unknown, maxItems: number, maxLen: number) =>
  Array.isArray(v)
    ? v
        .filter((x) => typeof x === "string" && x.trim())
        .slice(0, maxItems)
        .map((x) => (x as string).trim().slice(0, maxLen))
    : [];
const safeId = (v: unknown, fallback: string) => {
  const s =
    typeof v === "string"
      ? v
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 40)
      : "";
  return s || fallback;
};

// Deep-merges input over the defaults, keeping only keys the defaults define and
// only values of the same type. Unknown input can never break the shape.
function mergeShape<T>(base: T, input: unknown): T {
  if (Array.isArray(base)) return base;
  if (base && typeof base === "object") {
    const out: Record<string, unknown> = {};
    const src = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
    for (const [k, v] of Object.entries(base as Record<string, unknown>)) out[k] = mergeShape(v, src[k]);
    return out as T;
  }
  if (typeof base === "number") return (typeof input === "number" && Number.isFinite(input) ? input : base) as T;
  if (typeof base === "boolean") return (typeof input === "boolean" ? input : base) as T;
  if (typeof base === "string") return (typeof input === "string" ? input.slice(0, 4000) : base) as T;
  return base;
}

export function normalizeTokens(input: unknown): StyleTokens {
  const d = defaultTokens();
  const src = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const t = mergeShape(d, src);
  t.schema = STYLE_SCHEMA_VERSION;

  const idn = (src.identity ?? {}) as Record<string, unknown>;
  t.identity.bestFor = strList(idn.bestFor, 12, 60);
  t.identity.avoidFor = strList(idn.avoidFor, 12, 60);
  t.identity.keywords = strList(idn.keywords, 16, 40);
  t.motion.transitions = strList((src.motion as Record<string, unknown> | undefined)?.transitions, 12, 40);
  t.photo.textures = strList((src.photo as Record<string, unknown> | undefined)?.textures, 12, 80);
  t.photo.use = (["welcome", "sparing", "never"] as const).includes(t.photo.use) ? t.photo.use : "welcome";
  t.sound.instruments = strList((src.sound as Record<string, unknown> | undefined)?.instruments, 12, 40);
  const lvl = (src.sound as Record<string, unknown> | undefined)?.musicUnderVoiceDb;
  t.sound.musicUnderVoiceDb = typeof lvl === "number" && Number.isFinite(lvl) && lvl >= -40 && lvl <= -6 ? Math.round(lvl) : null;

  const roles = new Set(PALETTE_ROLES.map((r) => r.value));
  const seen = new Set<string>();
  const palette: PaletteColor[] = [];
  if (Array.isArray(src.palette)) {
    for (const raw of src.palette.slice(0, 12)) {
      if (!raw || typeof raw !== "object") continue;
      const c = raw as Record<string, unknown>;
      if (typeof c.hex !== "string" || !HEX.test(c.hex)) continue;
      const role = roles.has(c.role as PaletteRole) ? (c.role as PaletteRole) : "support";
      let id = safeId(c.id, role);
      while (seen.has(id)) id = `${id}-${palette.length + 1}`;
      seen.add(id);
      palette.push({ id, role, name: str(c.name, 40, role), hex: c.hex.toUpperCase(), usage: str(c.usage, 200) });
    }
  }
  t.palette = palette.length ? palette : d.palette;

  for (const f of [t.typography.latin.display, t.typography.latin.body, t.typography.arabic.display, t.typography.arabic.body]) {
    f.family =
      f.family
        .replace(/[^A-Za-z0-9 ]/g, "")
        .trim()
        .slice(0, 60) || "DM Sans";
    f.weight = Math.min(900, Math.max(100, Math.round(Number(f.weight) / 100) * 100)) || 400;
    if (f.transform !== "uppercase") f.transform = "none";
  }
  if (!roles.has(t.rendering.outline.color)) t.rendering.outline.color = "ink";
  t.format.fps = t.format.fps === 60 ? 60 : 30;
  return t;
}

export function normalizePackage(input: unknown): StylePackage {
  const src = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const docs: StyleDoc[] = [];
  const seenDocs = new Set<string>();
  if (Array.isArray(src.docs)) {
    for (const raw of src.docs.slice(0, 16)) {
      if (!raw || typeof raw !== "object") continue;
      const r = raw as Record<string, unknown>;
      const id = safeId(r.id, `doc-${docs.length + 1}`);
      if (seenDocs.has(id)) continue;
      seenDocs.add(id);
      docs.push({ id, title: str(r.title, 80, id) || id, body: str(r.body, 40000) });
    }
  }
  for (const core of CORE_DOCS) if (!seenDocs.has(core.id)) docs.push({ id: core.id, title: core.title, body: "" });

  const kinds = new Set(ASSET_KINDS.map((k) => k.value));
  const assets: StyleAsset[] = [];
  if (Array.isArray(src.assets)) {
    for (const raw of src.assets.slice(0, 40)) {
      if (!raw || typeof raw !== "object") continue;
      const r = raw as Record<string, unknown>;
      if (typeof r.key !== "string" || !/^assets\/[a-f0-9]{64}\.[a-z0-9]{2,5}$/.test(r.key)) continue;
      assets.push({
        id: safeId(r.id, `asset-${assets.length + 1}`),
        kind: kinds.has(r.kind as AssetKind) ? (r.kind as AssetKind) : "example",
        key: r.key,
        contentType: str(r.contentType, 80, "application/octet-stream"),
        size: typeof r.size === "number" ? r.size : 0,
        caption: str(r.caption, 400),
      });
    }
  }

  const components: StyleComponent[] = [];
  if (Array.isArray(src.components)) {
    for (const raw of src.components.slice(0, 60)) {
      if (!raw || typeof raw !== "object") continue;
      const r = raw as Record<string, unknown>;
      if (!str(r.name, 80)) continue;
      components.push({
        id: safeId(r.id, `component-${components.length + 1}`),
        kind: COMPONENT_KINDS.includes(r.kind as ComponentKind) ? (r.kind as ComponentKind) : "prop",
        name: str(r.name, 80),
        path: str(r.path, 200),
        notes: str(r.notes, 600),
      });
    }
  }
  return { tokens: normalizeTokens(src.tokens), docs, assets, components };
}

export function colorByRole(tokens: StyleTokens, role: PaletteRole, fallback = "#888888"): string {
  return tokens.palette.find((c) => c.role === role)?.hex ?? fallback;
}

export function fontFamilies(tokens: StyleTokens): { family: string; weight: number }[] {
  const t = tokens.typography;
  return [t.latin.display, t.latin.body, t.arabic.display, t.arabic.body].map((f) => ({ family: f.family, weight: f.weight }));
}

// A TypeScript module the renderer imports, so scene code uses the exact values
// instead of retyping them.
export function buildThemeModule(name: string, tokens: StyleTokens): string {
  const colors = tokens.palette.map((c) => `  ${JSON.stringify(c.id)}: ${JSON.stringify(c.hex)}, // ${c.role}: ${c.usage || c.name}`).join("\n");
  const body = { ...tokens, palette: undefined } as Record<string, unknown>;
  delete body.palette;
  return [
    `// Generated from the "${name}" style. Do not edit by hand: change the style in the dashboard.`,
    `export const colors = {\n${colors}\n} as const;`,
    `export const style = ${JSON.stringify(body, null, 2)} as const;`,
    "",
  ].join("\n\n");
}

// The short list of hard rules Claude must hold to on every video in a project.
/** Values this style sets that override a global skill's default. Listed in the contract and in the brief's Project overrides. */
export function styleOverrides(tokens: StyleTokens): string[] {
  const out: string[] = [];
  if (tokens.sound.musicUnderVoiceDb != null)
    out.push(`Sound: music sits ${-tokens.sound.musicUnderVoiceDb} dB under the voice for this style (overrides the Sound design skill's default).`);
  return out;
}

function photoRule(tokens: StyleTokens): string {
  const p = tokens.photo;
  if (p.use === "never") return "Real images: never. This look does not hold a photograph or a logo; draw the thing instead.";
  const set = [
    p.treatment ? `full treatment: ${p.treatment}` : "",
    p.light ? `light treatment: ${p.light}` : "",
    p.frame ? `in the scene: ${p.frame}` : "",
    p.logos ? `logos: ${p.logos}` : "",
    p.textures.length ? `textures: ${p.textures.join(", ")}` : "",
    p.credit ? `credit: ${p.credit}` : "",
  ].filter(Boolean);
  const lead = `Real images (photographs and logos): ${p.use === "sparing" ? "sparing, only where a drawing would not do" : "welcome where the script calls for the real thing"}. Never place one untreated.`;
  return set.length
    ? `${lead} ${set.join("; ")}.`
    : `${lead} This style has no photograph settings yet: propose a treatment that uses only its palette, texture and edge rules, show a still to a person, and save what is approved with update_style.`;
}

export function buildStyleContract(tokens: StyleTokens): string {
  const r = tokens.rendering;
  const t = tokens.typography;
  const lines = [
    `Colours: use only the palette (${tokens.palette.map((c) => `${c.name} ${c.hex}`).join(", ")}). No other colours, tints included, unless the art direction guide says so.`,
    `Fonts: Latin headline ${t.latin.display.family} ${t.latin.display.weight}, Latin body ${t.latin.body.family} ${t.latin.body.weight}; Arabic headline ${t.arabic.display.family} ${t.arabic.display.weight}, Arabic body ${t.arabic.body.family} ${t.arabic.body.weight}. No other families.`,
    `Drawing: ${r.technique}, depth ${r.depth}, fill ${r.fill}, corners ${r.corners}, outline ${r.outline.mode}${r.outline.mode === "none" ? "" : ` ${r.outline.width}px in ${r.outline.color}`}, shadow ${r.shadow.mode}, texture ${r.texture.mode}, glow ${r.glow ? "allowed on accents" : "never"}.`,
    `Captions: ${tokens.captions.position} position, ${tokens.captions.case} case, reveal per ${tokens.captions.reveal}, highlight ${tokens.captions.highlight}, background ${tokens.captions.background}.`,
    `Motion: ${tokens.motion.pace} pace, camera ${tokens.motion.camera}, easing ${tokens.motion.easing}, about ${tokens.motion.shotLengthSec}s per shot.`,
    `Characters: ${tokens.characters.use}.`,
    photoRule(tokens),
    `Format: ${tokens.format.aspect} at ${tokens.format.fps} fps.`,
    ...styleOverrides(tokens),
  ];
  return lines.map((l) => `- ${l}`).join("\n");
}
