// The rules of creators that need the database: whether something a creator's request names is
// theirs. A project is theirs when they own it; a video, voiceover, script, source, publication or
// account is theirs when it lives in one of their projects; a library style when they made it, a
// project's style copy when the project is theirs; a Claude token when it works for them. The team's
// library styles are shared with every creator to read and start from (kind "usableStyle"). Anything
// else answers 404, the same as something that does not exist, so a creator learns nothing about
// the team's work.
import type { Actor, Env } from "../../platform/env";
import { AppError, fail } from "../../platform/errors";
import { getVideoRow, getVoiceoverRow } from "../media";
import { findProject } from "../projects";
import { getPublicationRow, getSocialAccountRow } from "../publishing";
import { getScriptRow } from "../scripts";
import { findTokenOwner } from "../settings";
import { getSourceRow } from "../sources";
import { getStyleRow } from "../styles";
import { CREATOR_TOOLS, type RefKind, type Refs, refValue } from "./creators.rules";

const NOT_YOURS = "Not found. A creator account reaches only its own projects, styles, videos and publications.";

/** The project a thing lives in, or for a style or token whether it is the creator's. Throws 404 when unknown. */
async function ownerOf(env: Env, kind: RefKind, ref: string): Promise<string | null> {
  const ownerOfProject = async (projectId: string) => (await findProject(env, projectId)).owner_id;
  switch (kind) {
    case "self":
      return ref;
    case "project":
      return (await findProject(env, ref)).owner_id;
    case "video":
      return ownerOfProject((await getVideoRow(env, ref)).project_id);
    case "voiceover":
      return ownerOfProject((await getVoiceoverRow(env, ref)).project_id);
    case "script":
      return ownerOfProject((await getScriptRow(env, ref)).project_id);
    case "source":
      return ref.startsWith("vid_") ? ownerOfProject((await getVideoRow(env, ref)).project_id) : ownerOfProject((await getSourceRow(env, ref)).project_id);
    case "account":
      return ownerOfProject((await getSocialAccountRow(env, ref)).project_id);
    case "publication":
      return ownerOfProject((await getVideoRow(env, (await getPublicationRow(env, ref)).video_id)).project_id);
    case "style":
    case "usableStyle": {
      const style = await getStyleRow(env, ref);
      if (style.scope === "project") return style.project_id ? ownerOfProject(style.project_id) : null;
      return style.owner_id;
    }
    case "token":
      return findTokenOwner(env, ref);
  }
}

/** Refuses (404) unless what `ref` names belongs to the creator. A thing that does not exist is a 404 as well. */
export async function assertCreatorOwns(env: Env, creatorId: string, kind: RefKind, ref: string): Promise<void> {
  let owner: string | null;
  try {
    owner = await ownerOf(env, kind, ref);
  } catch (err) {
    // A 400 (a malformed reference) keeps its message; anything not found reads the same as not theirs.
    if (err instanceof AppError && err.status === 400) throw err;
    throw fail(404, NOT_YOURS);
  }
  if (owner === creatorId) return;
  // A team library style (no owner) is shared with every creator to read and start from.
  if (kind === "usableStyle" && owner === null && (await getStyleRow(env, ref)).scope === "library") return;
  throw fail(404, NOT_YOURS);
}

/** Checks every thing a request names (params, query, body) against the route's refs. */
export async function checkRequestRefs(
  env: Env,
  creatorId: string,
  refs: Refs,
  values: { params: Record<string, string>; query: (name: string) => string | undefined; body: () => Promise<Record<string, unknown>> },
): Promise<void> {
  for (const name of refs.requireQuery ?? []) {
    if (!refValue(values.query(name))) throw fail(400, `Say which ${name}: add ?${name}= to the request.`);
  }
  for (const [name, kind] of Object.entries(refs.params ?? {})) await assertCreatorOwns(env, creatorId, kind, values.params[name] ?? "");
  for (const [name, kind] of Object.entries(refs.query ?? {})) {
    const v = refValue(values.query(name));
    if (v) await assertCreatorOwns(env, creatorId, kind, v);
  }
  if (refs.body) {
    const body = await values.body();
    for (const [name, kind] of Object.entries(refs.body)) {
      const v = refValue(body[name]);
      if (v) await assertCreatorOwns(env, creatorId, kind, v);
    }
  }
}

/**
 * Before a Claude tool runs for a creator's token: the tool must be one a creator may use, the
 * listing tools must say which project, and everything the arguments name must be theirs.
 * Does nothing for the team's tokens.
 */
export async function checkCreatorTool(env: Env, actor: Actor, name: string, args: Record<string, unknown>): Promise<void> {
  const creatorId = actor.creatorId;
  if (!creatorId) return;
  const rule = CREATOR_TOOLS[name];
  if (!Object.hasOwn(CREATOR_TOOLS, name) || !rule)
    throw fail(403, `The tool ${name} is not available to a creator's token. Use the tools listed by tools/list.`);
  if (rule.requireOneOf && !rule.requireOneOf.some((a) => refValue(args[a]))) {
    throw fail(400, `Say which ${rule.requireOneOf.join(" or ")}: a creator's token lists one project at a time (list_projects shows yours).`);
  }
  for (const [arg, kind] of Object.entries(rule.args ?? {})) {
    const v = refValue(args[arg]);
    if (v) await assertCreatorOwns(env, creatorId, kind, v);
  }
}
