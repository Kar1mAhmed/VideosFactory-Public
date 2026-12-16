#!/usr/bin/env node
// Save a video's source package to the VideosFactory dashboard.
//
//   node scripts/save-source.mjs remotion/src/<video> --project-dir projects/<nn>-<name> \
//        --note "what this version is" --to "<link from save_video_source>"
//
// Collects: every file in the video's folder; every file it imports from
// elsewhere in remotion/src (followed recursively, so a shared character or
// theme comes along); the files it plays from remotion/public; and the text
// files of the project folder (script, facts, plan). --dry-run lists the files
// and stops.
//
// Only code and text are uploaded. A sound, image or voice file is never
// uploaded: it is saved as a pointer to the dashboard's sound library, image
// library or the registered voiceover. Sounds and voice are matched by their
// hash; a picture by the library slug in the images.json beside it. A media
// file that is in none of them is recorded by name and hash only.
//
// A component the video imports (remotion/src/components/<slug>/) is packaged
// like any other import, so the package still builds alone; its stamp tells the
// dashboard which version of the component the video used.
//
// The rules for when to run this and what SOURCE.md must contain are in the
// dashboard's "Video source" skill. No dependencies: Node 20 or newer.

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(REPO, "remotion", "src");
const PUBLIC = join(REPO, "remotion", "public");
const MAX_FILE = 30 * 1024 * 1024;
const CODE = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);
const PROJECT_TEXT = new Set([".md", ".json", ".txt", ".srt", ".vtt", ".csv", ".yml", ".yaml", ".mjs", ".js", ".ts"]);
const PROJECT_IMAGE = new Set([".png", ".jpg", ".jpeg", ".webp", ".svg"]);
const MEDIA = new Set([
  ".mp3",
  ".wav",
  ".ogg",
  ".m4a",
  ".aac",
  ".flac",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".avif",
  ".bmp",
  ".tif",
  ".tiff",
  ".mp4",
  ".mov",
  ".webm",
  ".mkv",
  ".woff",
  ".woff2",
  ".ttf",
  ".otf",
]);

const die = (msg) => {
  console.error(`save-source: ${msg}`);
  process.exit(1);
};

// ---- arguments ----
const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const flag = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return false;
  args.splice(i, 1);
  return true;
};
const to = opt("--to");
const projectDir = opt("--project-dir");
const note = opt("--note") ?? "";
const dryRun = flag("--dry-run");
const folderArg = args[0];
if (!folderArg) die('pass the video folder, e.g. remotion/src/batar (and --to "<link>" from save_video_source)');
const folder = resolve(REPO, folderArg);
if (!existsSync(folder) || !statSync(folder).isDirectory()) die(`not a folder: ${folderArg}`);
if (!folder.startsWith(SRC + sep)) die("the video folder must be inside remotion/src/");
if (!dryRun && !to) die('pass --to "<link>" from save_video_source, or --dry-run');

const rel = (abs) => relative(REPO, abs).split(sep).join("/");
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (e.name === "node_modules" || e.name.startsWith(".") ? [] : walk(join(dir, e.name))) : [join(dir, e.name)],
  );

// ---- collect ----
const picked = new Map(); // absolute path -> why it is in the package
const warnings = [];
const add = (abs, why) => {
  if (picked.has(abs)) return false;
  const size = statSync(abs).size;
  if (size > MAX_FILE) {
    warnings.push(`left out ${rel(abs)}: ${(size / 1024 / 1024).toFixed(1)} MB is over the 30 MB limit`);
    return false;
  }
  picked.set(abs, why);
  return true;
};

const resolveImport = (from, spec) => {
  const base = resolve(dirname(from), spec);
  for (const c of [base, ...[".ts", ".tsx", ".js", ".jsx", ".mjs", ".json"].map((e) => base + e), join(base, "index.ts"), join(base, "index.tsx")])
    if (existsSync(c) && statSync(c).isFile()) return c;
  return null;
};

const queue = [];
for (const f of walk(folder)) if (add(f, "video folder")) queue.push(f);
while (queue.length) {
  const file = queue.pop();
  if (!CODE.has(extname(file))) continue;
  // Comments are dropped first, so an import that is only mentioned in one is not followed.
  const code = readFileSync(file, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
  for (const m of code.matchAll(/(?:from\s+|import\s*\(\s*|import\s+|require\s*\(\s*)(['"])(\.{1,2}\/[^'"]+)\1/g)) {
    const target = resolveImport(file, m[2]);
    if (!target) {
      warnings.push(`${rel(file)} imports ${m[2]}, which was not found`);
      continue;
    }
    if (!target.startsWith(SRC + sep)) {
      warnings.push(`${rel(file)} imports ${rel(target)}, outside remotion/src: not packaged`);
      continue;
    }
    if (add(target, `imported by ${rel(file)}`)) queue.push(target);
  }
}

// Files played from remotion/public: an exact path in a string, or, for a
// path built in a template (`audio/koru/${name}.mp3`), the whole folder.
for (const [file] of [...picked]) {
  if (!CODE.has(extname(file)) && extname(file) !== ".json") continue;
  const code = readFileSync(file, "utf8");
  for (const m of [...code.matchAll(/["']((?:[\w.-]+\/)+)([^"'\s]*)["']/g), ...code.matchAll(/`((?:[\w.-]+\/)+)([^`\n]*)`/g)]) {
    const dir = m[1].replace(/\/$/, "");
    const exact = join(PUBLIC, dir, m[2]);
    if (m[2] && !m[2].includes("${") && existsSync(exact) && statSync(exact).isFile()) {
      add(exact, `played by ${rel(file)}`);
      continue;
    }
    const abs = join(PUBLIC, dir);
    if (!m[2].includes("${") || !existsSync(abs) || !statSync(abs).isDirectory()) continue;
    const inside = walk(abs);
    if (inside.length > 80) {
      warnings.push(
        `${rel(file)} builds paths under public/${dir}/ (${inside.length} files): too many to take whole, so none were packaged. Name the files exactly.`,
      );
      continue;
    }
    for (const f of inside) add(f, `folder used by ${rel(file)}`);
  }
}

if (projectDir) {
  const dir = resolve(REPO, projectDir);
  if (!existsSync(dir) || !statSync(dir).isDirectory()) die(`not a folder: ${projectDir}`);
  for (const f of walk(dir)) {
    const ext = extname(f).toLowerCase();
    if (PROJECT_TEXT.has(ext) && statSync(f).size <= 1024 * 1024) add(f, "project folder");
    // The original pictures, as pointers into the image library.
    else if (PROJECT_IMAGE.has(ext)) add(f, "project folder, original image");
  }
}

// Components the video imports: each folder under remotion/src/components/ carries a stamp
// (.component.json) written by get-component.mjs or save-component.mjs. The stamp and the
// docs come along, and the dashboard records which version the video was built with.
const COMPONENTS = join(SRC, "components");
const usedComponents = [];
for (const slug of [...new Set([...picked.keys()].filter((f) => f.startsWith(COMPONENTS + sep)).map((f) => relative(COMPONENTS, f).split(sep)[0]))].sort()) {
  const dir = join(COMPONENTS, slug);
  const stampFile = join(dir, ".component.json");
  if (!existsSync(stampFile)) {
    warnings.push(
      `remotion/src/components/${slug}/ has no stamp, so it is not a saved component and other sessions cannot fetch it. Save it with save_component, or move it into the video folder if it is only for this video.`,
    );
    continue;
  }
  const stamp = JSON.parse(readFileSync(stampFile, "utf8"));
  const mine = [...picked.keys()].filter((f) => f.startsWith(dir + sep));
  const modified = mine.some((f) => stamp.files?.[rel(f)] !== createHash("sha256").update(readFileSync(f)).digest("hex"));
  add(stampFile, "component stamp");
  if (existsSync(join(dir, "COMPONENT.md"))) add(join(dir, "COMPONENT.md"), "component docs");
  usedComponents.push({ id: stamp.id, slug, version: stamp.version, modified });
  if (modified)
    warnings.push(
      `the copy of component ${slug} (v${stamp.version}) was changed in this repo. If the change is good for other videos, save it as a new version with save_component; if it is only for this video, say so under Reusable pieces in SOURCE.md.`,
    );
}

if (![...picked.keys()].some((f) => f === join(folder, "SOURCE.md")))
  die(`${rel(folder)}/SOURCE.md is missing. Write it first (the Video source skill lists its sections).`);

// ---- what the build needs to be registered again ----
const name = relative(SRC, folder).split(sep)[0];
const meta = { folder: rel(folder), savedAt: new Date().toISOString() };
if (usedComponents.length) meta.components = usedComponents;
try {
  const pkg = JSON.parse(readFileSync(join(REPO, "remotion", "package.json"), "utf8"));
  meta.remotionVersion = pkg.dependencies?.remotion ?? "";
  meta.dependencies = pkg.dependencies ?? {};
  const scripts = Object.entries(pkg.scripts ?? {}).filter(([k, v]) => k === `render:${name}` || String(v).includes(`src/${name}/`));
  if (scripts.length) meta.renderScripts = Object.fromEntries(scripts);
} catch {
  warnings.push("could not read remotion/package.json");
}
try {
  const rootFile = join(SRC, "Root.tsx");
  const root = readFileSync(rootFile, "utf8");
  const imports = root
    .split("\n")
    .filter((l) => new RegExp(`from\\s+['"]\\./${name}/`).test(l))
    .map((l) => l.trim());
  const names = imports.flatMap((l) =>
    (/\{([^}]+)\}/.exec(l)?.[1] ?? "")
      .split(",")
      .map((s) =>
        s
          .trim()
          .split(/\s+as\s+/)
          .pop(),
      )
      .filter(Boolean),
  );
  const compositions = [...root.matchAll(/<Composition\b[^>]*\/>/g)]
    .map((m) => m[0])
    .filter((tag) => names.some((n) => new RegExp(`[{\\s(]${n}[}\\s)]`).test(tag)));
  if (imports.length || compositions.length) meta.root = { imports, compositions };
} catch {
  /* a video with its own entry file has nothing in Root.tsx */
}
const tags = [...picked.keys()]
  .filter((f) => CODE.has(extname(f)) && f.startsWith(folder + sep))
  .flatMap((f) => [...readFileSync(f, "utf8").matchAll(/<Composition\b[^>]*\/>/g)].map((m) => m[0]));
const allTags = [...(meta.root?.compositions ?? []), ...tags];
if (allTags.length) {
  const attr = (tag, a) =>
    /=(?:"([^"]+)"|\{(\d+)\})/
      .exec(tag.slice(tag.indexOf(`${a}=`) + a.length))
      ?.slice(1)
      .find(Boolean);
  meta.composition = allTags
    .map((t) => attr(t, "id"))
    .filter(Boolean)
    .join(", ");
  for (const a of ["width", "height", "fps", "durationInFrames"]) {
    const v = allTags[0].includes(`${a}=`) ? attr(allTags[0], a) : undefined;
    if (v && /^\d+$/.test(v)) meta[a] = Number(v);
  }
}
try {
  meta.commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: REPO, encoding: "utf8" }).trim();
} catch {
  /* not a git checkout */
}

// ---- manifest ----
const files = [...picked.keys()].sort().map((abs) => {
  const data = readFileSync(abs);
  return {
    abs,
    path: rel(abs),
    size: data.length,
    sha256: createHash("sha256").update(data).digest("hex"),
    md5: createHash("md5").update(data).digest("hex"),
    media: MEDIA.has(extname(abs).toLowerCase()),
  };
});
// The image library keeps links, not files, so a picture is matched by the library slug written
// beside it: an images.json in the picture's folder, { "images": [{ "file": "antilia.jpg", "slug": "antilia-street", ... }] }
// (prep-image.mjs reads the same file; extra fields are ignored).
const imageSlugs = new Map();
for (const dir of new Set(files.filter((f) => f.media).map((f) => dirname(f.abs)))) {
  const listFile = join(dir, "images.json");
  if (!existsSync(listFile)) continue;
  try {
    for (const e of JSON.parse(readFileSync(listFile, "utf8")).images ?? []) if (e?.file && e?.slug) imageSlugs.set(resolve(dir, e.file), String(e.slug));
  } catch {
    warnings.push(`${rel(listFile)} is not valid JSON, so its pictures are not matched to the image library.`);
  }
}

const total = files.filter((f) => !f.media).reduce((n, f) => n + f.size, 0);
const kb = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

console.log(`Package for ${rel(folder)}: ${files.length} files, ${kb(total)} of code and text to store`);
for (const f of files) console.log(`  ${f.path}  (${kb(f.size)}, ${picked.get(f.abs)}${f.media ? "; media: a pointer, not uploaded" : ""})`);
for (const c of usedComponents) console.log(`  component: ${c.slug} v${c.version}${c.modified ? " (copy changed here)" : ""}`);
for (const w of warnings) console.log(`  ! ${w}`);
if (dryRun) process.exit(0);

// ---- upload ----
const link = new URL(to);
const sub = (path) => {
  const u = new URL(link);
  u.pathname = `${link.pathname.replace(/\/$/, "")}/${path}`;
  return u;
};
const manifest = { note, meta, files: files.map(({ abs, path, size, sha256, md5 }) => ({ path, size, sha256, md5, image: imageSlugs.get(abs) })) };
const commit = async () => {
  const res = await fetch(sub("commit"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(manifest) });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) die(`the dashboard refused the package: ${out.error ?? res.status}`);
  return out;
};

let result = await commit();
if (!result.ok) {
  const need = new Set(result.missing);
  const send = files.filter((f) => need.delete(f.sha256));
  console.log(
    `Uploading ${send.length} new file${send.length === 1 ? "" : "s"} (${kb(send.reduce((n, f) => n + f.size, 0))}); the rest is already stored or is a pointer.`,
  );
  for (const f of send) {
    const res = await fetch(sub(`blob/${f.sha256}`), { method: "PUT", headers: { "content-type": "application/octet-stream" }, body: readFileSync(f.abs) });
    if (!res.ok) die(`upload of ${f.path} failed: ${(await res.json().catch(() => ({}))).error ?? res.status}`);
  }
  result = await commit();
  if (!result.ok) die(`storage still misses ${result.missing.length} file(s) after the upload. Run the command again.`);
}
for (const r of result.reused ?? []) console.log(`  pointer: ${r}`);
if (result.unlinked?.length) {
  console.log(`  ${result.unlinked.length} media file(s) are in no library, so the package has only their names:`);
  for (const u of result.unlinked) console.log(`    ${u}`);
  console.log(
    "  Add a sound with add_sound; record a picture with add_image and put its slug in the images.json beside it. Then run this again, unless a script of the package rebuilds them.",
  );
}
console.log(
  result.newBytes === 0
    ? `Nothing changed: the source is still at version ${result.version}.`
    : `Saved version ${result.version}: ${result.files} files, ${kb(result.size)} (${kb(result.newBytes)} new in storage).`,
);
