// MCP tools of projects: reading and filling in a project with a person: the project document, the setup guide,
// create and update, instructions, history, branding files and the project's style. Listed in mcp/registry.ts.
import { BRAND_FILE_KINDS, BRAND_HANDLE_PLATFORMS } from "../../../../shared/domain/branding";
import { VISUALS } from "../../../../shared/domain/visuals";
import { json, toBase64 } from "../../mcp/format";
import { N, PROJECT, S, obj } from "../../mcp/schema";
import type { Content, Tool } from "../../mcp/types";
import type { Actor, Env } from "../../platform/env";
import { wordCount } from "../../platform/format";
import { text } from "../../platform/validate";
import { countVideosByStatus, countVoiceovers } from "../media";
import { CLAUDE_PROVIDERS, DEFAULT_NEED, PROVIDERS, keyCreditNote, signLink } from "../settings";
import { brandUploadId } from "./branding.rules";
import { readBrandFile, removeBrandFile, startBrandUpload } from "./branding.service";
import { findOwner, patchProject, projectFacts } from "./edits.service";
import { instructionSections } from "./instructions.rules";
import { editProjectInstructions } from "./instructions.service";
import { creditForKey, readApiKey } from "./keys.service";
import { projectDocument, savedLine } from "./projects.markdown";
import { createProject, findProject, listProjectHistory, listProjects, restoreProject, setProjectStyleNamed } from "./projects.service";
import { historyEntry } from "./projects.view";
import { SETUP_GUIDE } from "./setup-guide.markdown";

/** The project document for the project a tool names. */
const documentOf = async (env: Env, ref: unknown, actor: Actor): Promise<string> => {
  const row = await findProject(env, ref);
  const [videos, voiceovers] = await Promise.all([countVideosByStatus(env, row.id), countVoiceovers(env, row.id)]);
  return projectDocument(row, await projectFacts(env, row, { videos, voiceovers }), actor.origin ?? "");
};

const SETTINGS_SCHEMA = {
  type: "object",
  description: "Only the keys you pass change.",
  additionalProperties: false,
  properties: {
    concept: S("The channel concept, a short paragraph: what the channel is, why someone watches a second video, what makes it different. Up to 2500 characters."),
    audience: S("Who watches: age, country, what they already know, where they watch"),
    tone: S("How it sounds: a few adjectives, and what it never sounds like"),
    pillars: { type: "array", items: { type: "string" }, maxItems: 15, description: "Recurring topics: the kinds of video the channel keeps making. Replaces the whole list." },
    videoLengthSec: N("Target length of a video in seconds, 5 to 600"),
    postsPerDay: N("Videos per day, 0 to 20"),
    voiceId: S("ElevenLabs voice id. Set it only to a voice the person chose."),
    voiceName: S("The voice's name, as people here will recognise it"),
    voiceModel: S("ElevenLabs model id, e.g. eleven_v4"),
    voiceStability: N("0 to 1. Lower is more expressive."),
    voiceSimilarity: N("0 to 1 (similarity_boost)"),
    voiceDirection: S("How the voice should perform: pace, energy, dialect, what to avoid"),
    voiceKeyId: S("Which ElevenLabs key the project uses: a key id from list_api_keys. An empty string means the default key. Change it only when a person asks."),
    voiceProvider: { type: "string", enum: ["modal", "elevenlabs"], description: "English and German projects: which service makes the voiceovers. modal = the team's voice models (generate_voiceover); elevenlabs = ElevenLabs with the voice settings above. Other languages always use ElevenLabs. Change it only when a person asks." },
    localVoice: S("English and German projects: which local voice generate_voiceover uses (en-f, en-d, de-d, de-l). Empty means the language default. Change it only when a person asks."),
    requireScriptApproval: { type: "boolean", description: "true = a person approves each script before it is produced; false (the default) = scripts Claude writes arrive approved, ready for a voiceover and video. Change it only when a person asks." },
    visuals: { type: "string", enum: [...VISUALS], description: "How the project's pictures are made. code = drawn in Remotion only (footage tools refuse); generated = every shot is an image and clip from the team's Modal models (Generated footage skill); mixed = Remotion with a few generated shots; auto = follow the style and ask when unclear. Change it only when a person asks." },
  },
};

const BRANDING_SCHEMA = {
  type: "object",
  description: "The channel's public identity on social media. Only the keys you pass change; handles merge per platform. Files are added with `add_branding_file`.",
  additionalProperties: false,
  properties: {
    channelName: S("The name viewers see on every platform, in the channel's language. It can differ from the project name."),
    tagline: S("One short line under the name, e.g. on a banner"),
    bio: S("The short profile bio. Under 80 characters if it is also used on TikTok, 150 for Instagram."),
    description: S("The long channel description for YouTube and Facebook, up to 2000 characters"),
    handles: {
      type: "object",
      additionalProperties: false,
      description: "Handle per platform, without the @. An empty string clears one. Only the platforms you pass change.",
      properties: Object.fromEntries(BRAND_HANDLE_PLATFORMS.map((p) => [p, { type: "string" }])),
    },
    logoConcept: S("What the logo is and why, and how to use it (colours, minimum size, what not to do)"),
    colors: { type: "array", maxItems: 12, items: { type: "object", properties: { name: { type: "string" }, hex: { type: "string", description: "#rrggbb" } }, required: ["hex"] }, description: "The brand colours. Replaces the whole list." },
    fonts: { type: "array", maxItems: 6, items: { type: "object", properties: { name: { type: "string" }, use: { type: "string" } }, required: ["name"] }, description: "The brand fonts and what each is for. Replaces the whole list." },
    notes: S("Anything else: handles that were taken, names that were rejected and why, where the source files live"),
  },
};

export const listProjectsTool: Tool = {
  name: "list_projects",
  description: "List every project with its id, slug, status, owner, language and style. Any tool that takes a project accepts the id, the slug or the name.",
  inputSchema: obj({}),
  run: async (env, _args, actor) =>
    json((await listProjects(env, actor.creatorId)).map((p) => ({ id: p.id, slug: p.slug, name: p.name, status: p.status, owner: p.owner_name ?? null, language: p.language, style: p.style_name, styleVersion: p.style_version, description: p.description }))),
};

export const projectTools: Tool[] = [
  {
    name: "get_project",
    description:
      "Read one project as it is filled in: id and slug, status, owner, style, voice, the channel concept, audience, tone, recurring topics, the full project instructions, how much has been made, and a list of what is still empty. Use it to answer questions about a project and before changing one. It is small; `get_production_brief` is the large document for making a video.",
    inputSchema: obj({ project: PROJECT }, ["project"]),
    run: async (env, a, actor) => documentOf(env, a.project, actor),
  },
  {
    name: "project_setup_guide",
    description:
      "How to set up or improve a project by talking with a person: how to run the interview, what to find out, where each answer is saved, and how to write the project instructions. Read it when someone asks for help creating a project, describing a channel, or writing its instructions. Pass a project to also get its current state.",
    inputSchema: obj({ project: S("Project id, slug or exact name, if it already exists") }),
    run: async (env, a, actor) => (a.project ? `${SETUP_GUIDE}\n\n---\n\n${await documentOf(env, a.project, actor)}` : SETUP_GUIDE),
  },
  {
    name: "create_project",
    description: "Create a project. It gets its own private copy of the chosen library style and starts as a draft. You can pass the settings and instructions you already know; fill the rest in later with `update_project`.",
    inputSchema: obj(
      {
        name: S("Project name"),
        style: S("Library style id or slug, from list_styles"),
        description: S("One sentence on what the channel is about"),
        language: S("Language code of the videos, e.g. en, ar or ar-EG"),
        owner: S("The person responsible: a name or id from list_team"),
        custom_instructions: S("Project instructions, markdown"),
        settings: SETTINGS_SCHEMA,
      },
      ["name", "style"],
    ),
    run: async (env, a, actor) => {
      const row = await createProject(env, { name: a.name, styleId: a.style, description: a.description, language: a.language, customInstructions: a.custom_instructions, settings: a.settings, ownerId: (await findOwner(env, a.owner)) ?? undefined }, actor);
      return `Created **${row.name}**. Project id \`${row.id}\`, slug \`${row.slug}\`.${actor.origin ? ` In the dashboard: ${actor.origin}/projects/${row.id}` : ""}\n\n${savedLine(row)}`;
    },
  },
  {
    name: "update_project",
    description:
      "Change a project: name, description, language, status, owner, any setting (channel concept, audience, tone, recurring topics, video length, videos per day, voice), or its branding (channel name, handles, bio, description, logo concept, colours, fonts). Only what you pass changes. Always give a `note`. The earlier state is kept in the project's history. To change part of the project instructions use `edit_project_instructions`; `custom_instructions` here replaces the whole document.",
    inputSchema: obj(
      {
        project: PROJECT,
        name: S("New name. The slug and id stay the same."),
        description: S("One sentence on what the channel is about, up to 400 characters"),
        language: S("Language code of the videos"),
        status: { type: "string", enum: ["draft", "active", "paused"], description: "Change it only when a person asks." },
        owner: S("The person responsible: a name or id from list_team. An empty string leaves it unassigned."),
        custom_instructions: S("Replaces the whole project instructions (markdown)"),
        settings: SETTINGS_SCHEMA,
        branding: BRANDING_SCHEMA,
        note: S("What changed and why, one line"),
      },
      ["project"],
    ),
    run: async (env, a, actor) => {
      const input = { name: a.name, description: a.description, language: a.language, status: a.status, settings: a.settings, customInstructions: a.custom_instructions, branding: a.branding, owner: a.owner, note: a.note };
      const { row, changed } = await patchProject(env, { project: a.project, ...input }, actor);
      if (!changed) return `Nothing changed: what you sent is what the project already has.\n\n${savedLine(row)}`;
      return `Saved **${row.name}** (\`${row.id}\`).\n\n${savedLine(row)}`;
    },
  },
  {
    name: "edit_project_instructions",
    description:
      "Change part of a project's instructions without resending the whole document. `set_section` writes one `## ` section (replacing it if the heading exists, adding it at the end if not), `remove_section` deletes one, `append` adds text at the end. Read the current text with `get_project` first. The earlier text is kept in the project's history.",
    inputSchema: obj(
      {
        project: PROJECT,
        mode: { type: "string", enum: ["set_section", "remove_section", "append"] },
        heading: S("The section heading without the ##, e.g. Hook. For set_section and remove_section."),
        body: S("Markdown. The section's new content, or the text to append."),
        note: S("What changed and why, one line"),
      },
      ["project", "mode"],
    ),
    run: async (env, a, actor) => {
      const row = await editProjectInstructions(env, { project: a.project, mode: a.mode, heading: a.heading, body: a.body, note: a.note }, actor);
      return `Saved. The instructions are now ${wordCount(row.custom_instructions)} words, sections: ${instructionSections(row.custom_instructions).join(", ") || "none"}.\n\n${savedLine(row)}`;
    },
  },
  {
    name: "get_project_history",
    description: "The recorded changes to a project, newest first: who changed what, when, and the note. Each entry can be undone with `restore_project`.",
    inputSchema: obj({ project: PROJECT, limit: N("How many, 1 to 100. Default 20.") }, ["project"]),
    run: async (env, a) => {
      const row = await findProject(env, a.project);
      const list = (await listProjectHistory(env, row.id, typeof a.limit === "number" ? a.limit : 20)).map(historyEntry);
      if (!list.length) return `No changes to ${row.name} have been recorded yet.`;
      return `# Changes to ${row.name}\n\n${list.map((h) => `- \`${h.id}\` ${h.at.slice(0, 16).replace("T", " ")} UTC, ${h.byName} changed ${h.changed}${h.note ? `. Note: ${h.note}` : ""}`).join("\n")}`;
    },
  },
  {
    name: "restore_project",
    description: "Put a project back to how it was just before one recorded change (name, description, language, status, owner, settings and instructions). Use it when a person asks to undo an edit. The restore is recorded too, so it can be undone.",
    inputSchema: obj({ project: PROJECT, change: S("The id of the change to undo, from get_project_history") }, ["project", "change"]),
    run: async (env, a, actor) => {
      const before = await findProject(env, a.project);
      const row = await restoreProject(env, { project: before.id, historyId: text(a.change, 40) }, actor);
      return `Restored **${row.name}**.\n\n${savedLine(row)}`;
    },
  },
  {
    name: "add_branding_file",
    description:
      "Add a logo, profile picture, banner or other branding image to a project's Branding tab. Returns a curl command that uploads the file (PNG, JPG, WebP, GIF or SVG, up to 15 MB); it appears on the tab once the upload succeeds. Upload final exports at the platform sizes, one call per file. Read the social-branding skill for the sizes and safe areas.",
    inputSchema: obj(
      {
        project: PROJECT,
        kind: { type: "string", enum: BRAND_FILE_KINDS, description: "logo (the mark itself, ideally transparent), avatar (square profile picture), banner (a cover or channel art), other" },
        label: S('What the file is, e.g. "YouTube banner 2560×1440" or "Profile picture 1080×1080"'),
        note: S("Why it is added, one line"),
      },
      ["project", "kind", "label"],
    ),
    run: async (env, a, actor) => {
      const { row, file } = await startBrandUpload(env, { project: a.project, kind: a.kind, label: a.label, note: a.note }, actor);
      const url = await signLink(env, { origin: actor.origin ?? "", purpose: "put", id: brandUploadId(row.id, file.id), minutes: 120, path: "branding" });
      return `Added the slot \`${file.id}\` (${file.kind}). Now upload the file. Set the content type to match it:\n\n\`\`\`bash\ncurl -fsS -X PUT -H "Content-Type: image/png" --data-binary @"path/to/file.png" "${url}"\n\`\`\`\n\nThe link works for two hours and takes one upload. An unfinished slot is cleared after a day.`;
    },
  },
  {
    name: "remove_branding_file",
    description: "Remove one file from a project's Branding tab, e.g. an old logo the person replaced. The earlier state stays in the project's history.",
    inputSchema: obj({ project: PROJECT, file: S("The file id, from get_project"), note: S("Why, one line") }, ["project", "file"]),
    run: async (env, a, actor) => {
      const row = await removeBrandFile(env, { project: a.project, fileId: text(a.file, 40), note: text(a.note, 300) }, actor);
      return `Removed. ${savedLine(row)}`;
    },
  },
  {
    name: "get_branding_file",
    description: "Look at one branding file of a project (logo, profile picture, banner), e.g. to check it before suggesting changes.",
    inputSchema: obj({ project: PROJECT, file: S("The file id, from get_project") }, ["project", "file"]),
    run: async (env, a): Promise<Content[]> => {
      const file = await readBrandFile(env, { project: a.project, fileId: text(a.file, 40) });
      if (file.picture.kind === "svg") return [{ type: "text", text: file.caption }, { type: "text", text: file.picture.text }];
      return [{ type: "text", text: file.caption }, { type: "image", data: toBase64(file.picture.bytes), mimeType: file.contentType }];
    },
  },
  {
    name: "set_project_style",
    description:
      "Give a project a different style from the library. The project gets a fresh copy of that style and its current copy is put away, together with any edits made to it. Do it only when a person asks for a different look, and tell them first that edits to the current style will no longer apply.",
    inputSchema: obj({ project: PROJECT, style: S("Library style id or slug, from list_styles") }, ["project", "style"]),
    run: async (env, a, actor) => {
      const { row, style } = await setProjectStyleNamed(env, { project: a.project, libraryStyleId: text(a.style, 80) }, actor);
      return `**${row.name}** now uses its own copy of ${style?.name ?? "the style"} (style id \`${style?.id ?? ""}\`). Read the new style with get_production_brief before making anything.`;
    },
  },
];

/** The credit note under an ElevenLabs key (empty for other services, the server secret, or when the check fails). */
async function creditNote(env: Env, keyId: string, provider: string, chars: unknown): Promise<string> {
  if (provider !== "elevenlabs") return "";
  const need = typeof chars === "number" && chars > 0 ? Math.round(chars) : DEFAULT_NEED;
  const c = await creditForKey(env, keyId, need).catch(() => null);
  return c ? `\n\n${keyCreditNote(c.credit, c.instead, need)}` : "";
}

// Listed in mcp/registry.ts right after list_api_keys (settings), where it has always been.
export const getApiKeyTool: Tool = {
  name: "get_api_key",
  description:
    "The value of an API key for an outside service, so you can call it yourself (for example ElevenLabs text to speech for a voiceover). Pass the project: you get the key that project is set to use, or the service's default. For ElevenLabs the answer also says how many credits the key has left (checked live) and, when it cannot cover the job, which key to use instead. Use the key only for that project's work, never print it in a reply, a file or a log, and do not store it anywhere.",
  inputSchema: obj({
    project: S("Project id, slug or name. Its chosen key is returned."),
    provider: { type: "string", enum: CLAUDE_PROVIDERS, description: "The service. Default elevenlabs." },
    key: S("A key's name or id, to ask for that one instead of the project's"),
    chars: N(`About how many characters you will generate with it (all takes and sound effects). Default ${DEFAULT_NEED}.`),
  }),
  run: async (env, a, actor) => {
    const { provider, project, key } = await readApiKey(env, { project: a.project, provider: a.provider, key: a.key }, actor);
    if (!key) return `No ${PROVIDERS[provider].label} key has been added. Ask a person to add one under Settings, Configuration.`;
    return `${PROVIDERS[provider].label} key **${key.name}** (${key.why}${project ? ` for ${project.name}` : ""}):\n\n\`\`\`\n${key.value}\n\`\`\`\n\nSend it as the \`xi-api-key\` header. Keep it out of files, commits and anything you show the person.${await creditNote(env, key.id, provider, a.chars)}`;
  },
};
