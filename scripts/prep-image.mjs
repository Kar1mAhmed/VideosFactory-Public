#!/usr/bin/env node
// Prepare real images for a video: crop, grey master, and halftone ink plates.
//
//   node scripts/prep-image.mjs projects/<nn>-<name>/images/images.json
//
// Reads the manifest next to the source images and writes, for each image:
//   remotion/public/images/<video>/<id>.jpg          cropped (and resized to "width"), normalised grey master
//   remotion/public/images/<video>/<id>-colour.jpg   the same crop in its own colours
//   remotion/public/images/<video>/<id>-<plate>.png  one PNG per ink plate: white where ink prints, alpha elsewhere
//   remotion/src/<video>/images.json                 what scene code needs: sizes, cut path, credit
// Plates carry no colour: the scene tints them with the style's inks, so no hex value lives in an image.
// Needs ffmpeg on PATH. Deterministic: the same manifest gives the same files.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const manifestPath = resolve(process.argv[2] ?? "");
if (!process.argv[2]) {
  console.error("usage: node scripts/prep-image.mjs projects/<nn>-<name>/images/images.json");
  process.exit(1);
}
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const srcDir = dirname(manifestPath);
const outDir = join(repo, "remotion", "public", "images", manifest.video);
mkdirSync(outDir, { recursive: true });

const ff = (args) => execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: "inherit" });
const n = (v) => Number(v).toFixed(5);

/**
 * A rotated dot screen as an ffmpeg geq expression, drawn at 2× and scaled down for soft dot edges.
 * Ink prints where darkness × gain + bias beats the screen. tone "mid" prints the mid-greys only
 * (a second, lighter plate), "dark" prints in proportion to darkness (the key plate).
 */
const plateFilter = ({ period, angle, gain = 1, bias = 0, tone = "dark" }) => {
  const a = (angle * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const p = period * 2;
  const u = `(X*${n(c)}+Y*${n(s)})`;
  const v = `(Y*${n(c)}-X*${n(s)})`;
  const screen = `(0.5+0.25*(cos(2*PI*${u}/${p})+cos(2*PI*${v}/${p})))`;
  const d = `(1-r(X,Y)/255)`;
  const amount = tone === "mid" ? `(1-abs(${d}-0.5)*2)*${n(gain)}+${n(bias)}` : `${d}*${n(gain)}+${n(bias)}`;
  return `scale=iw*2:ih*2:flags=lanczos,format=gbrap,geq=r=255:g=255:b=255:a='255*gt(${amount},${screen})',scale=iw/2:ih/2:flags=area`;
};

const out = { video: manifest.video, images: {} };
for (const im of manifest.images) {
  const src = join(srcDir, im.file);
  const [x, y, w, h] = im.crop;
  const ow = im.width ?? w;
  const oh = Math.round((h * ow) / w / 2) * 2;
  const grey = `crop=${w}:${h}:${x}:${y},scale=${ow}:${oh}:flags=lanczos,format=gray,normalize=smoothing=0,eq=contrast=1.12`;
  ff(["-i", src, "-vf", grey, "-q:v", "2", join(outDir, `${im.id}.jpg`)]);
  // colour master, for a light treatment where the photograph itself shows through the inks
  ff(["-i", src, "-vf", `crop=${w}:${h}:${x}:${y},scale=${ow}:${oh}:flags=lanczos`, "-q:v", "2", join(outDir, `${im.id}-colour.jpg`)]);
  const plates = [];
  for (const pl of im.plates ?? []) {
    ff(["-i", src, "-vf", `${grey},${plateFilter(pl)}`, "-frames:v", "1", join(outDir, `${im.id}-${pl.name}.png`)]);
    plates.push(pl.name);
  }
  // cut path: source pixels → 0..1 of the crop
  const k = im.cutSpace?.scale ?? 1;
  const cut = (im.cut ?? []).map(([px, py]) => [+((px * k - x) / w).toFixed(4), +((py * k - y) / h).toFixed(4)]);
  out.images[im.id] = {
    w: ow,
    h: oh,
    master: `images/${manifest.video}/${im.id}.jpg`,
    colour: `images/${manifest.video}/${im.id}-colour.jpg`,
    plates: Object.fromEntries(plates.map((p) => [p, `images/${manifest.video}/${im.id}-${p}.png`])),
    cut,
    subject: im.subject,
    credit: im.source.credit,
    licence: im.source.licence,
    page: im.source.page,
  };
  console.log(`${im.id}: ${ow}×${oh}, plates ${plates.join(", ") || "none"}, cut ${cut.length} points`);
}
const codeManifest = join(repo, "remotion", "src", manifest.video, "images.json");
writeFileSync(codeManifest, JSON.stringify(out, null, "\t") + "\n");
console.log(`wrote ${codeManifest}`);
