// The pure rules of creators: what a creator may reach in the dashboard API and which Claude tools a
// creator's token may call, and which of their parameters name something that must be the creator's
// own. Anything not listed is refused: a route or tool added later stays team-only until it is
// listed here on purpose (docs/ARCHITECTURE.md, "Creators").

/** The kinds of thing a request can name that must belong to the creator. A "source" may also be
 * named by the video made from it (vid_…), as save_video_source's made_from allows. A "usableStyle"
 * is one they may read and start from: their own, or one of the team's library styles (shared with
 * every creator, read-only); "style" is one they may change, their own only. */
export type RefKind = "project" | "video" | "voiceover" | "style" | "usableStyle" | "script" | "source" | "publication" | "account" | "token" | "self";

/** Where a request names things: URL params, query values and JSON body fields, each with its kind. */
export interface Refs {
  params?: Record<string, RefKind>;
  query?: Record<string, RefKind>;
  body?: Record<string, RefKind>;
  /** Query values a creator must send (a list across every project is the team's). */
  requireQuery?: string[];
}

export interface CreatorRoute extends Refs {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  /** Only for a creator an admin turned Claude on for (their tokens and the MCP connection). */
  claude?: true;
}

const P = { id: "project" } as const;

/** Every /api route a creator may call (after sign-in). The paths are as mounted under /api. */
export const CREATOR_ROUTES: CreatorRoute[] = [
  // Their own account.
  { method: "POST", path: "/auth/password" },
  { method: "PUT", path: "/auth/theme" },
  { method: "GET", path: "/users/:id/avatar", params: { id: "self" } },
  { method: "POST", path: "/users/:id/avatar", params: { id: "self" } },
  { method: "DELETE", path: "/users/:id/avatar", params: { id: "self" } },

  // Projects they own. A new one starts from one of their own styles or one of the team's.
  { method: "GET", path: "/projects" },
  { method: "POST", path: "/projects", body: { styleId: "usableStyle" } },
  { method: "GET", path: "/projects/:id", params: P },
  { method: "PATCH", path: "/projects/:id", params: P },
  { method: "DELETE", path: "/projects/:id", params: P },
  { method: "GET", path: "/projects/:id/history", params: P },
  { method: "POST", path: "/projects/:id/restore", params: P },
  { method: "POST", path: "/projects/:id/style", params: P, body: { styleId: "usableStyle" } },
  { method: "GET", path: "/projects/:id/brief", params: P },

  // Styles they made and their projects' copies, and the team's library styles to read and start from.
  { method: "GET", path: "/styles" },
  { method: "POST", path: "/styles", body: { fromStyleId: "usableStyle" } },
  { method: "GET", path: "/styles/:id", params: { id: "usableStyle" } },
  { method: "PUT", path: "/styles/:id", params: { id: "style" } },
  { method: "POST", path: "/styles/:id/restore", params: { id: "style" } },
  { method: "POST", path: "/styles/:id/publish", params: { id: "style" } },
  { method: "DELETE", path: "/styles/:id", params: { id: "style" } },
  // Style files are stored by the hash of their bytes: a key cannot be guessed.
  { method: "GET", path: "/assets/:file" },
  { method: "POST", path: "/assets" },

  // Videos and voiceovers of their projects.
  { method: "GET", path: "/videos", query: { project: "project" } },
  { method: "GET", path: "/videos/:id", params: { id: "video" } },
  { method: "GET", path: "/videos/:id/file", params: { id: "video" } },
  { method: "GET", path: "/videos/:id/poster", params: { id: "video" } },
  { method: "PATCH", path: "/videos/:id", params: { id: "video" } },
  { method: "DELETE", path: "/videos/:id", params: { id: "video" } },
  { method: "POST", path: "/videos/:id/remove-file", params: { id: "video" } },
  { method: "GET", path: "/videos/:id/checks", params: { id: "video" } },
  { method: "POST", path: "/videos/:id/checks", params: { id: "video" } },
  { method: "POST", path: "/videos/:id/checks/:platform/ack", params: { id: "video" } },
  { method: "POST", path: "/videos/:id/manual-posts", params: { id: "video" } },
  { method: "GET", path: "/voiceovers", query: { project: "project" } },
  { method: "GET", path: "/voiceovers/voices" },
  { method: "POST", path: "/voiceovers/generate", body: { project: "project", scriptId: "script", video: "video" } },
  { method: "GET", path: "/voiceovers/:id", params: { id: "voiceover" } },
  { method: "GET", path: "/voiceovers/:id/file", params: { id: "voiceover" } },
  { method: "GET", path: "/voiceovers/:id/words", params: { id: "voiceover" } },
  { method: "PATCH", path: "/voiceovers/:id", params: { id: "voiceover" } },
  { method: "DELETE", path: "/voiceovers/:id", params: { id: "voiceover" } },
  { method: "GET", path: "/voices" },
  { method: "GET", path: "/voices/:id" },

  // Publishing their videos to the accounts of their projects.
  { method: "GET", path: "/social-accounts", query: { project: "project" } },
  { method: "GET", path: "/social-accounts/:id/tiktok-creator", params: { id: "account" } },
  { method: "PATCH", path: "/social-accounts/:id", params: { id: "account" }, body: { projectId: "project" } },
  { method: "DELETE", path: "/social-accounts/:id", params: { id: "account" } },
  { method: "GET", path: "/social-accounts/:provider/connect", query: { project: "project" }, requireQuery: ["project"] },
  { method: "GET", path: "/publications", query: { video: "video" }, requireQuery: ["video"] },
  { method: "POST", path: "/publications", body: { videoId: "video" } },
  { method: "GET", path: "/publications/:id", params: { id: "publication" } },
  { method: "POST", path: "/publications/:id/publish", params: { id: "publication" } },
  { method: "DELETE", path: "/publications/:id", params: { id: "publication" } },
  { method: "GET", path: "/platform-rules" },

  // The team's library, to read and use.
  { method: "GET", path: "/sounds" },
  { method: "GET", path: "/sounds/search" },
  { method: "GET", path: "/sounds/:id" },
  { method: "GET", path: "/sounds/:id/file" },
  { method: "GET", path: "/components" },
  { method: "GET", path: "/components/:id" },
  { method: "GET", path: "/components/:id/file" },
  { method: "GET", path: "/components/:id/preview" },
  { method: "GET", path: "/skills" },
  { method: "GET", path: "/skills/:id" },

  // Their own Claude tokens.
  { method: "GET", path: "/claude", claude: true },
  { method: "POST", path: "/claude/tokens", claude: true },
  { method: "DELETE", path: "/claude/tokens/:id", params: { id: "token" }, claude: true },
];

/** The route a request matches, with the values of its params, or null when a creator may not call it. */
export function matchCreatorRoute(method: string, path: string): { route: CreatorRoute; params: Record<string, string> } | null {
  const parts = path.split("/").filter(Boolean);
  for (const route of CREATOR_ROUTES) {
    if (route.method !== method && !(method === "HEAD" && route.method === "GET")) continue;
    const pattern = route.path.split("/").filter(Boolean);
    if (pattern.length !== parts.length) continue;
    const params: Record<string, string> = {};
    let ok = true;
    for (let i = 0; i < pattern.length; i++) {
      if (pattern[i].startsWith(":")) params[pattern[i].slice(1)] = decodeURIComponent(parts[i]);
      else if (pattern[i] !== parts[i]) {
        ok = false;
        break;
      }
    }
    if (ok) return { route, params };
  }
  return null;
}

/**
 * The Claude tools a creator's token may call, with the arguments that name something of theirs.
 * Tools that list across projects take `requireArgs`: the creator says which project (or video).
 * Tools that list everything (list_projects, list_styles, get_started) limit themselves by the
 * actor. Everything else (the team's ideas, scripts, keys, people, footage, community) is refused.
 */
export const CREATOR_TOOLS: Record<string, { args?: Record<string, RefKind>; requireOneOf?: string[] }> = {
  get_started: {},
  list_projects: {},
  get_production_brief: { args: { project: "project" } },
  get_project: { args: { project: "project" } },
  project_setup_guide: { args: { project: "project" } },
  create_project: { args: { style: "usableStyle" } },
  update_project: { args: { project: "project" } },
  edit_project_instructions: { args: { project: "project" } },
  get_project_history: { args: { project: "project" } },
  restore_project: { args: { project: "project" } },
  add_branding_file: { args: { project: "project" } },
  remove_branding_file: { args: { project: "project" } },
  get_branding_file: { args: { project: "project" } },
  set_project_style: { args: { project: "project", style: "usableStyle" } },

  list_styles: {},
  get_style: { args: { style: "usableStyle" } },
  get_style_asset: { args: { style: "usableStyle" } },
  create_style: { args: { base_style: "usableStyle" } },
  update_style: { args: { style: "style" } },
  add_style_asset: { args: { style: "style" } },
  get_style_upload_link: { args: { style: "style" } },
  list_style_versions: { args: { style: "usableStyle" } },
  restore_style: { args: { style: "style" } },
  publish_style: { args: { style: "style" } },

  add_voiceover: { args: { project: "project", video: "video", script_id: "script" } },
  list_voiceovers: { args: { project: "project" }, requireOneOf: ["project"] },
  generate_voiceover: { args: { project: "project", script_id: "script" } },
  get_voiceover: { args: { voiceover: "voiceover" } },
  search_voices: { args: { project: "project" } },
  add_video: { args: { project: "project", voiceover: "voiceover", script_id: "script", source: "source" } },
  get_video_upload_links: { args: { video: "video" } },
  replace_video_file: { args: { video: "video", voiceover: "voiceover", source: "source" } },
  update_video: { args: { video: "video", source: "source" } },
  list_videos: { args: { project: "project" }, requireOneOf: ["project"] },
  get_video: { args: { video: "video" } },

  save_video_source: { args: { project: "project", voiceover: "voiceover", source: "source", made_from: "source" } },
  get_video_source: { args: { source: "source" } },
  read_source_file: { args: { source: "source" } },
  list_video_sources: { args: { project: "project" }, requireOneOf: ["project"] },

  schedule_video: { args: { video: "video" } },
  list_publications: { args: { project: "project", video: "video" }, requireOneOf: ["project", "video"] },
  reschedule_publication: { args: { publication: "publication" } },
  cancel_publication: { args: { publication: "publication" } },
  list_platform_rules: {},

  // The team's library, to read and use.
  search_images: {},
  get_images: {},
  list_sounds: {},
  search_sounds: {},
  sound_library_overview: {},
  get_sounds: {},
  list_skills: {},
  get_skill: {},
  search_components: { args: { project: "project" } },
  get_component: {},
  read_component_file: {},
};

export const isCreatorTool = (name: string): boolean => Object.hasOwn(CREATOR_TOOLS, name);

/** A value that names something: a non-empty string (ids, slugs, names). Other values are left to the tool to refuse. */
export const refValue = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
