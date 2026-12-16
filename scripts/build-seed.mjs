// Compiles seed/ into src/worker/seed/bundle.json (text the Worker installs) and
// src/worker/seed/assets.manifest.json (files to upload to R2 with seed:assets).

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const seedDir = join(root, "seed");
const outDir = join(root, "src", "worker", "seed");

const TYPES = { ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif" };
const EXT = { "image/svg+xml": "svg", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
const DOCS = [
  ["guide", "Art direction"],
  ["characters", "Characters"],
  ["motion", "Motion"],
  ["sound", "Sound"],
];
const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const problems = [];
const dirs = (p) =>
  existsSync(p)
    ? readdirSync(p)
        .filter((n) => statSync(join(p, n)).isDirectory())
        .sort()
    : [];
const read = (p) => readFileSync(p, "utf8").replace(/^\uFEFF/, "");

const styles = [];
const assetFiles = [];

for (const slug of dirs(join(seedDir, "styles"))) {
  const dir = join(seedDir, "styles", slug);
  const where = `styles/${slug}`;
  if (!SLUG.test(slug)) problems.push(`${where}: folder name must be lowercase letters, digits and hyphens`);
  const manifestPath = join(dir, "style.json");
  if (!existsSync(manifestPath)) {
    problems.push(`${where}: style.json is missing`);
    continue;
  }
  let manifest;
  try {
    manifest = JSON.parse(read(manifestPath));
  } catch (e) {
    problems.push(`${where}/style.json: ${e.message}`);
    continue;
  }
  if (!manifest.name || !manifest.tokens) problems.push(`${where}/style.json: needs "name" and "tokens"`);
  for (const key of ["identity", "palette", "typography", "rendering", "captions", "motion", "characters", "sound", "format"]) {
    if (manifest.tokens && manifest.tokens[key] === undefined) problems.push(`${where}/style.json: tokens.${key} is missing`);
  }

  const docs = [];
  for (const [id, title] of DOCS) {
    const p = join(dir, `${id}.md`);
    if (!existsSync(p)) problems.push(`${where}: ${id}.md is missing`);
    else docs.push({ id, title, body: read(p).trim() });
  }

  const assets = [];
  const examplesPath = join(dir, "examples", "examples.json");
  if (existsSync(examplesPath)) {
    let list = [];
    try {
      list = JSON.parse(read(examplesPath));
    } catch (e) {
      problems.push(`${where}/examples/examples.json: ${e.message}`);
    }
    list.forEach((item, i) => {
      const file = join(dir, "examples", item.file ?? "");
      const type = TYPES[extname(file).toLowerCase()];
      if (!item.file || !existsSync(file)) return problems.push(`${where}/examples: ${item.file} is listed but missing`);
      if (!type) return problems.push(`${where}/examples/${item.file}: unsupported file type`);
      const bytes = readFileSync(file);
      if (bytes.length > 300 * 1024) problems.push(`${where}/examples/${item.file}: ${Math.round(bytes.length / 1024)} KB is over the 300 KB limit`);
      const key = `assets/${createHash("sha256").update(bytes).digest("hex")}.${EXT[type]}`;
      assets.push({
        id: `${item.kind ?? "example"}-${i + 1}`,
        kind: item.kind ?? "example",
        key,
        contentType: type,
        size: bytes.length,
        caption: item.caption ?? "",
      });
      assetFiles.push({ key, contentType: type, file });
    });
  }

  styles.push({
    slug,
    name: manifest.name,
    summary: manifest.summary ?? "",
    order: manifest.order ?? 100,
    tokens: manifest.tokens,
    docs,
    assets,
    components: manifest.components ?? [],
  });
}
styles.sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));

const skills = [];
const skillsDir = join(seedDir, "skills");
for (const name of existsSync(skillsDir)
  ? readdirSync(skillsDir)
      .filter((n) => n.endsWith(".md"))
      .sort()
  : []) {
  const slug = name.replace(/\.md$/, "");
  const raw = read(join(skillsDir, name));
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) {
    problems.push(`skills/${name}: front matter is missing`);
    continue;
  }
  const meta = Object.fromEntries(
    m[1]
      .split(/\r?\n/)
      .map((line) => line.match(/^(\w+):\s*(.*)$/))
      .filter(Boolean)
      .map(([, k, v]) => [k, v.replace(/^["']|["']$/g, "")]),
  );
  if (!meta.name) problems.push(`skills/${name}: front matter needs a name`);
  skills.push({ slug, name: meta.name ?? slug, description: meta.description ?? "", order: Number(meta.order) || 100, body: m[2].trim() });
}
skills.sort((a, b) => a.order - b.order);

if (problems.length) {
  console.error("Seed problems:\n" + problems.map((p) => "  - " + p).join("\n"));
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
const claudeInstructions = read(join(seedDir, "claude-instructions.md")).trim();
writeFileSync(join(outDir, "bundle.json"), JSON.stringify({ styles, skills, claudeInstructions }));
const unique = [...new Map(assetFiles.map((a) => [a.key, a])).values()];
writeFileSync(join(outDir, "assets.manifest.json"), JSON.stringify(unique, null, 2));
console.log(`seed: ${styles.length} styles, ${skills.length} skills, ${unique.length} asset files`);
