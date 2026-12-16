// Uploads the starter library's example frames to R2.
//   node scripts/upload-seed-assets.mjs --local    (the local dev bucket)
//   node scripts/upload-seed-assets.mjs --remote   (the real bucket)
// Keys are content hashes, so running it twice is harmless.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const target = process.argv.includes("--remote") ? "--remote" : process.argv.includes("--local") ? "--local" : null;
if (!target) {
  console.error("Say where to upload: --local or --remote");
  process.exit(1);
}
const manifestPath = join(root, "src", "worker", "seed", "assets.manifest.json");
if (!existsSync(manifestPath)) {
  console.error("Run `npm run seed:build` first.");
  process.exit(1);
}
const BUCKET = "videos-factory-assets";
const assets = JSON.parse(readFileSync(manifestPath, "utf8"));
const wrangler = join(root, "node_modules", "wrangler", "bin", "wrangler.js");

let done = 0;
for (const a of assets) {
  execFileSync(process.execPath, [wrangler, "r2", "object", "put", `${BUCKET}/${a.key}`, "--file", a.file, "--content-type", a.contentType, target], {
    cwd: root,
    stdio: ["ignore", "ignore", "inherit"],
  });
  done += 1;
  console.log(`${done}/${assets.length} ${a.key}`);
}
console.log(`Uploaded ${done} files (${target.slice(2)}).`);
