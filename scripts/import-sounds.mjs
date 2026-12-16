// Puts the starter sounds into the sound library: files to R2, rows to D1.
//   node scripts/import-sounds.mjs --local  --from ../reels
//   node scripts/import-sounds.mjs --remote --from ../reels
// seed/sounds/manifest.json describes each sound; its `file` is a path inside
// the folder given with --from (the audio itself is not kept in this branch).
// Running it twice is harmless: files are keyed by hash and rows by a fixed id.

import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const target = args.includes("--remote") ? "--remote" : args.includes("--local") ? "--local" : null;
const from = args.includes("--from") ? resolve(args[args.indexOf("--from") + 1] ?? "") : null;
if (!target || !from) {
  console.error("Usage: node scripts/import-sounds.mjs --local|--remote --from <folder with the audio>");
  process.exit(1);
}
const BUCKET = "videos-factory-assets";
const DB = "videos-factory-db";
const TYPES = { ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg", ".m4a": "audio/mp4", ".aac": "audio/aac", ".flac": "audio/flac" };
const wrangler = join(root, "node_modules", "wrangler", "bin", "wrangler.js");
const manifest = JSON.parse(readFileSync(join(root, "seed", "sounds", "manifest.json"), "utf8"));

const slugify = (t) =>
  t
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
const q = (v) => (v === null || v === undefined ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

function probe(file) {
  const d = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" });
  const durationMs = d.status === 0 && Number(d.stdout) > 0 ? Math.round(Number(d.stdout) * 1000) : null;
  const l = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "ebur128", "-f", "null", "-"], { encoding: "utf8" });
  const m = l.status === 0 ? /Integrated loudness:\s+I:\s+(-?[\d.]+) LUFS/.exec(l.stderr ?? "") : null;
  const lufs = m && Number(m[1]) > -70 ? Math.round(Number(m[1]) * 10) / 10 : null;
  return { durationMs, lufs };
}

const ts = new Date().toISOString();
const rows = [];
const slugs = new Set();
let n = 0;
for (const s of manifest) {
  const file = join(from, s.file);
  if (!existsSync(file)) {
    console.error(`Missing: ${file}`);
    process.exit(1);
  }
  const type = TYPES[extname(file).toLowerCase()];
  if (!type) throw new Error(`Unsupported file type: ${file}`);
  const bytes = readFileSync(file);
  const key = `audio/${createHash("sha256").update(bytes).digest("hex")}${extname(file).toLowerCase()}`;
  const slug = slugify(s.name);
  if (slugs.has(slug)) throw new Error(`Two sounds would share the slug ${slug}`);
  slugs.add(slug);
  const { durationMs, lufs } = probe(file);
  execFileSync(process.execPath, [wrangler, "r2", "object", "put", `${BUCKET}/${key}`, "--file", file, "--content-type", type, target], {
    cwd: root,
    stdio: ["ignore", "ignore", "inherit"],
  });
  rows.push(
    `INSERT OR IGNORE INTO sounds (id, slug, kind, name, description, category, tags_json, file_key, content_type, size, duration_ms, loudness_lufs, is_loop, source, source_url, license, credit, notes, created_by, created_at, updated_at) VALUES (${[
      `snd_seed_${createHash("sha256").update(slug).digest("hex").slice(0, 12)}`,
      slug,
      s.kind,
      s.name,
      s.description ?? "",
      s.category ?? "",
      JSON.stringify(s.tags ?? []),
      key,
      type,
      bytes.length,
      durationMs,
      lufs,
      s.loop ? 1 : 0,
      s.source ?? "",
      s.sourceUrl ?? "",
      s.license ?? "",
      s.credit ?? "",
      s.notes ?? "",
      null,
      ts,
      ts,
    ]
      .map(q)
      .join(", ")});`,
  );
  n += 1;
  console.log(`${n}/${manifest.length} ${slug}${durationMs ? ` ${(durationMs / 1000).toFixed(1)}s` : ""}${lufs !== null ? ` ${lufs} LUFS` : ""}`);
}
const sqlFile = join(mkdtempSync(join(tmpdir(), "vf-sounds-")), "sounds.sql");
writeFileSync(sqlFile, rows.join("\n") + "\n");
execFileSync(process.execPath, [wrangler, "d1", "execute", DB, target, "--file", sqlFile, "--yes"], { cwd: root, stdio: ["ignore", "ignore", "inherit"] });
console.log(`Imported ${n} sounds (${target.slice(2)}). Sounds already in the library were left as they are.`);
