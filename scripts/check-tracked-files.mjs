// Video work stays on the machine that made it; git holds the dashboard and the
// renderer setup only. This fails `npm run check` when a file that .gitignore
// covers is tracked, when audio or video is tracked outside the allowed folders,
// or when any tracked file is over the size limit.
import { execFileSync } from "node:child_process";
import { statSync } from "node:fs";

const MAX_BYTES = 1024 * 1024;
const MEDIA = /\.(mp4|mov|webm|mkv|mp3|wav|m4a|ogg|aac|flac)$/i;
// Voice reference clips the speech service needs to run.
const MEDIA_ALLOWED = ["services/tts/voices/"];

const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
    .split("\0")
    .filter(Boolean);

let tracked;
try {
  tracked = git("ls-files", "-z");
} catch {
  console.log("check:tracked skipped: not a git checkout");
  process.exit(0);
}

const problems = [];
for (const file of git("ls-files", "-z", "-ci", "--exclude-standard")) {
  problems.push(`${file}: covered by .gitignore but tracked`);
}
for (const file of tracked) {
  if (MEDIA.test(file) && !MEDIA_ALLOWED.some((dir) => file.startsWith(dir))) {
    problems.push(`${file}: audio or video does not belong in git`);
  }
  let size = 0;
  try {
    size = statSync(file).size;
  } catch {
    continue; // deleted in the working tree
  }
  if (size > MAX_BYTES) problems.push(`${file}: ${(size / MAX_BYTES).toFixed(1)} MB, over the 1 MB limit`);
}

if (problems.length > 0) {
  console.error("Files that must stay local are tracked by git:\n");
  for (const line of [...new Set(problems)]) console.error("  " + line);
  console.error("\nStop tracking a file with: git rm --cached <file>");
  console.error("Video work is kept in the dashboard, not in git: see docs/engineering/local-files.md");
  process.exit(1);
}
console.log(`check:tracked passed (${tracked.length} files)`);
