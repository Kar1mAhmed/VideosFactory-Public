#!/usr/bin/env node
// Fetch a component (a reusable code piece) into this repo.
//
//   node scripts/get-component.mjs "<link from get_component>" [--force]
//
// Writes the component's code to remotion/src/components/<slug>/ and its media
// to remotion/public/components/<slug>/, and leaves a stamp (.component.json)
// that says which version the folder holds. A folder that already holds an
// unchanged older version is updated. A folder whose files were edited here is
// left alone unless --force: save your changes as a new version first, or move
// them into the video.
// No dependencies: Node 20 or newer.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const STAMP = ".component.json";
// Stops the script without process.exit(), which crashes Node on Windows while a request is closing.
class Stop extends Error {}
process.on("uncaughtException", (e) => {
  if (!(e instanceof Stop)) console.error(e);
  process.exitCode = e.ok ? 0 : 1;
});
const die = (msg) => {
  console.error(`get-component: ${msg}`);
  throw new Stop();
};

const args = process.argv.slice(2);
const force = args.includes("--force");
const linkArg = args.find((a) => /^https?:\/\//.test(a));
if (!linkArg) die("pass the link from get_component in quotes");

const link = new URL(linkArg);
const sub = (path, extra = {}) => {
  const u = new URL(link);
  u.pathname = `${link.pathname.replace(/\/$/, "")}/${path}`;
  for (const [k, v] of Object.entries(extra)) u.searchParams.set(k, v);
  return u;
};
const sha = (buf) => createHash("sha256").update(buf).digest("hex");
const at = (path) => {
  const target = join(REPO, ...path.split("/"));
  if (!resolve(target).startsWith(REPO + sep)) die(`refusing a path outside the repo: ${path}`);
  return target;
};

const res = await fetch(sub("manifest"));
const manifest = await res.json().catch(() => ({}));
if (!res.ok) die(manifest.error ?? `the dashboard answered ${res.status}`);

const folder = join(REPO, "remotion", "src", "components", manifest.slug);
const stampFile = join(folder, STAMP);
const stamp = existsSync(stampFile) ? JSON.parse(readFileSync(stampFile, "utf8")) : null;
// Files of the version this folder was fetched as: a file still equal to it was not edited here.
const was = stamp?.files ?? {};

const todo = [];
const linkOnly = []; // library images: a link, not a file
const edited = [];
let same = 0;
for (const f of manifest.files) {
  const target = at(f.path);
  if (existsSync(target)) {
    const have = sha(readFileSync(target));
    if (have === f.sha256) {
      same++;
      continue;
    }
    if (was[f.path] !== have) edited.push(f.path);
  }
  todo.push({ ...f, target });
}
if (edited.length && !force)
  die(
    `${edited.length} file(s) of ${manifest.slug} were changed here and would be overwritten:\n  ${edited.join("\n  ")}\nNothing was written. If the change is worth keeping for other videos, save it as a new version (save_component); if it is only for this video, move it into the video's folder. --force overwrites.`,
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
// Files the older version had and this one dropped, when they were not edited here.
const now = new Set(manifest.files.map((f) => f.path));
let removed = 0;
for (const [path, hash] of Object.entries(was)) {
  if (now.has(path)) continue;
  const target = at(path);
  if (existsSync(target) && sha(readFileSync(target)) === hash) {
    rmSync(target);
    removed++;
  }
}
mkdirSync(folder, { recursive: true });
writeFileSync(
  stampFile,
  JSON.stringify(
    {
      id: manifest.id,
      slug: manifest.slug,
      version: manifest.version,
      // A picture fetched by hand from its link may differ from the saved one: it is not counted as edited.
      files: Object.fromEntries(manifest.files.filter((f) => !linkOnly.some((l) => l.path === f.path)).map((f) => [f.path, f.sha256])),
    },
    null,
    2,
  ) + "\n",
);

console.log(
  `${manifest.name} (${manifest.slug}) v${manifest.version}${stamp && stamp.version !== manifest.version ? `, was v${stamp.version}` : ""}: ${todo.length} written, ${same} already identical${removed ? `, ${removed} removed` : ""}.`,
);
if (manifest.current > manifest.version) console.log(`Note: this is version ${manifest.version}; the current one is ${manifest.current}.`);
console.log(`Code: remotion/src/components/${manifest.slug}/  Import it in a video with: from '../components/${manifest.slug}'`);
console.log(`Read remotion/src/components/${manifest.slug}/COMPONENT.md before using it.`);
const needs = manifest.meta?.requires ?? [];
if (needs.length) console.log(`It needs these components too; fetch each with get_component: ${needs.map((r) => r.slug).join(", ")}`);
if (linkOnly.length) {
  console.log(
    `\n${linkOnly.length} picture(s) are library images, which keep a link, not a file. Get them with get_images (${[...new Set(linkOnly.map((f) => f.origin.slice(6)))].join(", ")}) and save each to its path:`,
  );
  for (const f of linkOnly) console.log(`  ${f.path}  <- ${f.origin}`);
  console.log("If a link has died, a similar picture found with the image's search terms is fine; check the crop in images.json still fits it.");
}
