// The files a footage job leaves in R2 (footage/<job id>/<file>), served as downloads.
import type { Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { serveWhole } from "../../platform/storage";
import { FILE } from "./footage.rules";

export async function serveFootageFile(env: Env, jobId: string, file: string): Promise<Response> {
  if (!FILE.test(file)) throw fail(400, "Bad file name.");
  return serveWhole(env, `footage/${jobId}/${file}`, "That file is not in this job.", (obj) => ({
    "content-type": obj.httpMetadata?.contentType ?? "application/octet-stream",
    "content-length": String(obj.size),
    "cache-control": "private, max-age=3600",
    "content-disposition": `attachment; filename="${file}"`,
  }));
}
