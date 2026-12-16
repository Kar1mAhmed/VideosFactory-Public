#!/usr/bin/env node
// Save a component (a reusable code piece) to the VideosFactory dashboard.
//
//   node scripts/save-component.mjs <slug> --note "what this version is" \
//        [--preview still.png] --to "<link from save_component>"
//
// Collects every file in remotion/src/components/<slug>/ and the media in
// remotion/public/components/<slug>/, checks the build contract, uploads the
// code and text, and writes the stamp (.component.json) that says which
// version the folder holds. --dry-run lists the files, runs the checks and stops.
//
// Only code and text are uploaded. A sound or image is saved as a pointer to
// the dashboard's sound or image library, so it must be in that library first:
// a sound is matched by its hash, a picture by the library slug in the
// images.json beside it.
//
// When to save a component and what COMPONENT.md must contain are in the
// dashboard's "Components" skill. No dependencies: Node 20 or newer.

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(REPO, "remotion", "src");
const COMPONENTS = join(SRC, "components");
const PUBLIC = join(REPO, "remotion", "public", "components");
const STAMP = ".component.json";
const CODE = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);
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
const PREVIEW = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };

// Stops the script without process.exit(), which crashes Node on Windows while a request is closing.
class Stop extends Error {}
process.on("uncaughtException", (e) => {
  if (!(e instanceof Stop)) console.error(e);
  process.exitCode = e.ok ? 0 : 1;
});
const die = (msg) => {
  console.error(`save-component: ${msg}`);
  throw new Stop();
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
const note = opt("--note") ?? "";
const previewArg = opt("--preview");
const dryRun = flag("--dry-run");
if (!args[0]) die('pass the component\'s slug, e.g. manqool-mascot (and --to "<link>" from save_component)');
const slug = args[0].replace(/\\/g, "/").replace(/\/$/, "").split("/").pop();
const folder = join(COMPONENTS, slug);
if (!existsSync(folder) || !statSync(folder).isDirectory()) die(`not a folder: remotion/src/components/${slug}. A component's code lives there.`);
if (!dryRun && !to) die('pass --to "<link>" from save_component, or --dry-run');
const preview = previewArg ? resolve(process.cwd(), previewArg) : null;
if (preview && (!existsSync(preview) || !PREVIEW[extname(preview).toLowerCase()])) die(`--preview must be an existing PNG, JPG or WebP file: ${previewArg}`);

const rel = (abs) => relative(REPO, abs).split(sep).join("/");
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (e.name === "node_modules" || e.name.startsWith(".") ? [] : walk(join(dir, e.name))) : e.name === STAMP ? [] : [join(dir, e.name)],
  );

// ---- collect ----
const picked = walk(folder);
const publicDir = join(PUBLIC, slug);
if (existsSync(publicDir)) picked.push(...walk(publicDir));

// ---- the build contract ----
const errors = [];
const warnings = [];
if (!existsSync(join(folder, "COMPONENT.md"))) errors.push("COMPONENT.md is missing. Write it first (the Components skill lists its sections).");
if (!["index.tsx", "index.ts", "index.jsx", "index.js", "index.mjs"].some((n) => existsSync(join(folder, n))))
  errors.push("there is no index file. One entry file (index.tsx or index.ts) exports everything a video imports.");
if (!existsSync(join(folder, "demo.tsx")))
  warnings.push("no demo.tsx: a small demo composition is how the preview picture is made and how the next session sees every variant.");

const resolveImport = (from, spec) => {
  const base = resolve(dirname(from), spec);
  for (const c of [base, ...[".ts", ".tsx", ".js", ".jsx", ".mjs", ".json"].map((e) => base + e), join(base, "index.ts"), join(base, "index.tsx")])
    if (existsSync(c) && statSync(c).isFile()) return c;
  return null;
};
const tracked = (abs) => {
  try {
    execFileSync("git", ["ls-files", "--error-unmatch", rel(abs)], { cwd: REPO, stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};

const requires = new Map(); // slug -> version, from that folder's stamp
const repoImports = new Set();
for (const file of picked) {
  if (!CODE.has(extname(file))) continue;
  const raw = readFileSync(file, "utf8");
  const code = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  if (/\bMath\.random\s*\(/.test(code))
    errors.push(`${rel(file)} calls Math.random(): a component must render the same frame the same way. Use a seeded helper and take the seed as a prop.`);
  if (/\bDate\.now\s*\(|\bnew Date\s*\(\s*\)/.test(code)) errors.push(`${rel(file)} reads the clock: a component must be deterministic.`);
  for (const m of code.matchAll(/(?:from\s+|import\s*\(\s*|import\s+|require\s*\(\s*)(['"])(\.{1,2}\/[^'"]+)\1/g)) {
    const target = resolveImport(file, m[2]);
    if (!target) {
      errors.push(`${rel(file)} imports ${m[2]}, which was not found.`);
      continue;
    }
    if (target.startsWith(folder + sep)) continue;
    if (/\.words\.json$/.test(target)) {
      errors.push(`${rel(file)} imports the word timings ${rel(target)}. A component takes its timing through props; only a video knows its voiceover.`);
      continue;
    }
    if (target.startsWith(COMPONENTS + sep)) {
      const other = relative(COMPONENTS, target).split(sep)[0];
      const stampFile = join(COMPONENTS, other, STAMP);
      if (!existsSync(stampFile))
        errors.push(
          `${rel(file)} imports the component folder ${other}, which has no stamp: it is not a saved component. Save ${other} first, or move that code into this component.`,
        );
      else requires.set(other, JSON.parse(readFileSync(stampFile, "utf8")).version ?? null);
      continue;
    }
    if (target.startsWith(SRC + sep) && relative(SRC, target).split(sep).length > 1 && relative(SRC, target).split(sep)[0] !== "lib") {
      errors.push(`${rel(file)} imports ${rel(target)}, which belongs to a video. Copy what it needs into the component, so it works without that video.`);
      continue;
    }
    if (!tracked(target))
      errors.push(`${rel(file)} imports ${rel(target)}, which is not in git, so another machine does not have it. Move it into the component.`);
    else repoImports.add(rel(target));
  }
}

// ---- manifest ----
const files = picked.sort().map((abs) => {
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

const kb = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const entry = ["index.tsx", "index.ts", "index.jsx", "index.js", "index.mjs"].map((n) => join(folder, n)).find((f) => existsSync(f));
const exportsList = entry
  ? [
      ...new Set(
        [...readFileSync(entry, "utf8").matchAll(/export\s+(?:const|function|class|type|interface|enum)\s+(\w+)/g)]
          .map((m) => m[1])
          .concat(
            [...readFileSync(entry, "utf8").matchAll(/export\s*(?:type\s*)?\{([^}]+)\}/g)].flatMap((m) =>
              m[1]
                .split(",")
                .map((s) =>
                  s
                    .trim()
                    .split(/\s+as\s+/)
                    .pop(),
                )
                .filter(Boolean),
            ),
          ),
      ),
    ]
  : [];
const meta = {
  folder: rel(folder),
  savedAt: new Date().toISOString(),
  exports: exportsList.slice(0, 80),
  requires: [...requires].map(([s, version]) => ({ slug: s, version })),
  repoImports: [...repoImports],
};
try {
  meta.remotionVersion = JSON.parse(readFileSync(join(REPO, "remotion", "package.json"), "utf8")).dependencies?.remotion ?? "";
} catch {
  /* no renderer package.json */
}

console.log(`Component ${slug}: ${files.length} files, ${kb(files.filter((f) => !f.media).reduce((n, f) => n + f.size, 0))} of code and text`);
for (const f of files) console.log(`  ${f.path}  (${kb(f.size)}${f.media ? "; media: a pointer, not uploaded" : ""})`);
if (meta.requires.length) console.log(`  needs components: ${meta.requires.map((r) => `${r.slug}${r.version ? ` v${r.version}` : ""}`).join(", ")}`);
if (meta.repoImports.length) console.log(`  needs from the repo: ${meta.repoImports.join(", ")}`);
for (const w of warnings) console.log(`  ! ${w}`);
for (const e of errors) console.log(`  x ${e}`);
if (errors.length) die(`${errors.length} problem(s) above stop the save. A component must work on a machine that has only the repo and the component library.`);
if (dryRun) throw Object.assign(new Stop(), { ok: true });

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
  if (!res.ok) die(`the dashboard refused the component: ${out.error ?? res.status}`);
  return out;
};

let result = await commit();
if (!result.ok) {
  const need = new Set(result.missing);
  const send = files.filter((f) => need.delete(f.sha256));
  console.log(`Uploading ${send.length} new file${send.length === 1 ? "" : "s"} (${kb(send.reduce((n, f) => n + f.size, 0))}).`);
  for (const f of send) {
    const res = await fetch(sub(`blob/${f.sha256}`), { method: "PUT", headers: { "content-type": "application/octet-stream" }, body: readFileSync(f.abs) });
    if (!res.ok) die(`upload of ${f.path} failed: ${(await res.json().catch(() => ({}))).error ?? res.status}`);
  }
  result = await commit();
  if (!result.ok) die(`storage still misses ${result.missing.length} file(s) after the upload. Run the command again.`);
}
for (const p of result.pointers ?? []) console.log(`  pointer: ${p}`);

if (preview) {
  const res = await fetch(sub("preview"), { method: "PUT", headers: { "content-type": PREVIEW[extname(preview).toLowerCase()] }, body: readFileSync(preview) });
  if (!res.ok) die(`the files are saved, but the preview was refused: ${(await res.json().catch(() => ({}))).error ?? res.status}`);
  console.log("  preview picture saved.");
} else if (result.version === 1)
  console.log("  ! no --preview: render a still of demo.tsx and run this again with --preview, so the piece can be judged without fetching it.");

// The stamp says which version this folder holds, so a video that uses it is recorded against that version.
writeFileSync(
  join(folder, STAMP),
  JSON.stringify(
    { id: result.id, slug: result.slug ?? slug, version: result.version, files: Object.fromEntries(files.map((f) => [f.path, f.sha256])) },
    null,
    2,
  ) + "\n",
);
console.log(
  result.changed
    ? `Saved ${slug} version ${result.version}: ${result.files} files, ${kb(result.size)}.`
    : `Nothing changed: ${slug} is still at version ${result.version}.`,
);
