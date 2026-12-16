#!/usr/bin/env node
// Restore a saved source package into this repo.
//
//   node scripts/restore-source.mjs "<link from get_video_source>" [--into <folder>] [--force]
//
// Writes every file of the package back to its path (remotion/src/<video>/…,
// remotion/public/audio/…, projects/<nn>-<name>/…). A file that already
// exists with the same content is skipped; one that differs stops the restore
// before anything is written, unless --force. --into restores under another
// folder (to read a package without touching the working tree).
// No dependencies: Node 20 or newer.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const die = (msg) => {
  console.error(`restore-source: ${msg}`);
  process.exit(1);
};

const args = process.argv.slice(2);
const force = args.includes("--force");
const intoAt = args.indexOf("--into");
const into = intoAt >= 0 ? resolve(process.cwd(), args[intoAt + 1] ?? die("--into needs a folder")) : REPO;
const linkArg = args.find((a) => /^https?:\/\//.test(a));
if (!linkArg) die("pass the link from get_video_source in quotes");

const link = new URL(linkArg);
const sub = (path, extra = {}) => {
  const u = new URL(link);
  u.pathname = `${link.pathname.replace(/\/$/, "")}/${path}`;
  for (const [k, v] of Object.entries(extra)) u.searchParams.set(k, v);
  return u;
};
const sha = (buf) => createHash("sha256").update(buf).digest("hex");

const res = await fetch(sub("manifest"));
const manifest = await res.json().catch(() => ({}));
if (!res.ok) die(manifest.error ?? `the dashboard answered ${res.status}`);

const todo = [];
const conflicts = [];
let same = 0;
const linkOnly = []; // library images: a link, not a file
const rebuild = []; // media that was in no library: the package has its name, not its bytes
for (const f of manifest.files) {
  if (f.origin === "unlinked") {
    if (!existsSync(join(into, ...f.path.split("/")))) rebuild.push(f.path);
    continue;
  }
  const target = join(into, ...f.path.split("/"));
  if (!resolve(target).startsWith(into + sep)) die(`refusing a path outside the target folder: ${f.path}`);
  if (existsSync(target)) {
    if (sha(readFileSync(target)) === f.sha256) {
      same++;
      continue;
    }
    conflicts.push(f.path);
  }
  todo.push({ ...f, target });
}
if (conflicts.length && !force)
  die(
    `${conflicts.length} file(s) here differ from the package and would be overwritten:\n  ${conflicts.join("\n  ")}\nNothing was written. Use --into <folder> to restore elsewhere, or --force to overwrite.`,
  );

for (const f of todo) {
  const r = await fetch(sub("file", { path: f.path, version: String(manifest.version) }));
  // A library image keeps a link, not a file: the session gets it with get_images.
  if (!r.ok && r.status === 404 && f.origin?.startsWith("image:")) {
    linkOnly.push(f);
    continue;
  }
  if (!r.ok) die(`could not fetch ${f.path}: ${(await r.json().catch(() => ({}))).error ?? r.status}`);
  const data = Buffer.from(await r.arrayBuffer());
  if (sha(data) !== f.sha256) die(`${f.path} arrived damaged (hash mismatch). Run the command again.`);
  mkdirSync(dirname(f.target), { recursive: true });
  writeFileSync(f.target, data);
}

console.log(
  `Restored ${manifest.id} v${manifest.version} (${manifest.title}) into ${into}: ${todo.length} written${conflicts.length ? ` (${conflicts.length} overwritten)` : ""}, ${same} already identical.`,
);
if (linkOnly.length) {
  console.log(
    `\n${linkOnly.length} picture(s) are library images, which keep a link, not a file. Get them with get_images (${[...new Set(linkOnly.map((f) => f.origin.slice(6)))].join(", ")}) and save each to its path:`,
  );
  for (const f of linkOnly) console.log(`  ${f.path}  <- ${f.origin}`);
  console.log("If a link has died, a similar picture found with the image's search terms is fine; check the crop in images.json still fits it.");
}
if (rebuild.length) {
  console.log(
    `\n${rebuild.length} media file(s) are named in the package but were in no library, so they are not restored. SOURCE.md says where each comes from:`,
  );
  for (const r of rebuild) console.log(`  ${r}`);
}
const meta = manifest.meta ?? {};
if (meta.folder) console.log(`Video folder: ${meta.folder}. Read its SOURCE.md first.`);
const root = meta.root ?? {};
if (root.imports?.length || root.compositions?.length) {
  console.log("\nIf remotion/src/Root.tsx does not have them, put these lines back:");
  for (const l of [...(root.imports ?? []), ...(root.compositions ?? [])]) console.log(`  ${l}`);
}
if (meta.renderScripts && Object.keys(meta.renderScripts).length) {
  console.log("\nIf remotion/package.json does not have them, put these scripts back:");
  for (const [k, v] of Object.entries(meta.renderScripts)) console.log(`  "${k}": ${JSON.stringify(v)}`);
}
if (meta.remotionVersion) console.log(`\nBuilt with Remotion ${meta.remotionVersion}${meta.commit ? `, renderer repo at ${meta.commit}` : ""}.`);
