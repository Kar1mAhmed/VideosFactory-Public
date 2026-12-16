// Chat openers shared by the MCP server (as prompts) and the dashboard (as
// "copy this into Claude" dialogs), so the two never drift.

export function setupPrompt(project: string, about = ""): string {
  return [
    "Connect to the videos-factory MCP server and call get_started.",
    "",
    project
      ? "Help me fill in a project. I do not want to type into forms: ask me, and write it down for me."
      : "Help me create a new project. I do not want to type into forms: ask me, and write it down for me.",
    "",
    project ? `Project ID: ${project}` : "The project does not exist yet.",
    about.trim() ? `What I can say now: ${about.trim()}` : "",
    "",
    "Work in this order:",
    project
      ? "1. Call project_setup_guide with the project ID above. It returns how to run this and what the project already has."
      : "1. Call project_setup_guide. Then ask me for the channel's name and language, propose two or three styles from list_styles, and create the project with create_project.",
    "2. Tell me in a few lines what is already filled and what is empty.",
    "3. Interview me two or three questions at a time. When I am unsure, give me options to pick from.",
    "4. Save each thing as we settle it and tell me what you saved. Where something is already written, show me the change and wait for my yes.",
    "5. Write the project instructions section by section with edit_project_instructions.",
    "6. For the voice, search with search_voices and give me links to listen to. I choose.",
    "7. Then the branding: read the social-branding skill (get_skill), propose a few channel names with matching handles, a bio and a channel description, and save what I pick. Show me logo directions I can compare before making the files.",
    "8. At the end, call get_project and tell me what is done and what is left for me.",
    "",
    "Do not make a video, and do not set the project to active unless I ask.",
  ]
    .filter((l, i, all) => l !== "" || all[i - 1] !== "")
    .join("\n");
}

export type ScriptJob = "queue" | "write" | "feedback" | "produce" | "full";

// What a person pastes into Claude to move a project's scripts along. The
// dashboard also saves "write" and "full" as requests, so get_script_work
// lists them even in a session that was started without this text.
export function scriptPrompt(job: ScriptJob, project: string, name: string, opts: { count?: number; brief?: string } = {}): string {
  const head = [
    "Connect to the videos-factory MCP server and call get_started.",
    "",
    `Project: "${name}" (Project ID: ${project})`,
    "",
    `Call get_script_work for ${project} and read all of it first.`,
  ];
  const n = opts.count ?? 5;
  const brief = opts.brief?.trim() ? [`What I want: ${opts.brief.trim()}`] : [];
  const body: Record<ScriptJob, string[]> = {
    queue: [
      "Then do everything it lists, in its order: open requests, general notes, scripts to revise. Do not make voiceovers or videos unless a request says so. At the end tell me in a few lines what you did and what is waiting for me.",
    ],
    write: [
      `Write ${n} new script${n === 1 ? "" : "s"} for this project and save them with add_scripts. If get_script_work lists an open request for them, pass its id.`,
      ...brief,
      "Call list_scripts and list_videos first so no topic repeats. Follow the project's script-writing rules and instructions exactly. Do not make voiceovers or videos in this job: only write the scripts.",
    ],
    feedback: [
      "I left comments on the Scripts tab. Handle every open one:",
      "- A comment on one script: revise that script with revise_script and resolve the comment with a reply saying what you changed.",
      '- A general note, or a script comment you judge applies to every script: write it as a rule into the project instructions\' "Script writing" section (edit_project_instructions), then resolve it with applied_to_project true.',
      "- If a comment is unclear, answer it with a question instead of guessing.",
      "Then tell me what you changed.",
    ],
    produce: [
      "Make the voiceover and the video for every approved script it lists, one at a time, following get_production_brief and the production workflow skill.",
      "Use the approved text word for word (add only audio tags). Pass the script id as script_id to add_voiceover and add_video.",
      "Do not ask me again about the scripts: they are approved. Stop and ask only if something blocks you.",
    ],
    full: [
      `Make ${n} complete video${n === 1 ? "" : "s"} for this project, straight through: write the scripts with add_scripts and pass the id of the open "full" request, so they arrive approved, then voiceover and video for each, following get_production_brief and the production workflow skill.`,
      ...brief,
      "Call list_scripts and list_videos first so no topic repeats. When all are registered, close the request with close_script_request.",
    ],
  };
  return [...head, "", ...body[job]].join("\n");
}

// Just the social media branding: channel name, handles, bio, logo and banners.
export function brandingPrompt(project: string, name: string): string {
  return [
    "Connect to the videos-factory MCP server and call get_started.",
    "",
    `Help me with the social media branding of the project "${name}". Project ID: ${project}`,
    "",
    "Read the social-branding skill with get_skill and the project with get_project first. Then, in this order:",
    "1. Propose three to five channel names that fit the concept, audience and language, each with a matching handle. I pick.",
    "2. Write the bio and the channel description, and save the name, handles, bio and description with update_project (branding).",
    "3. Propose logo directions, draw them as a page I can compare, and refine the one I pick: colours, font, profile picture.",
    "4. Export the final files at the platform sizes and add each one with add_branding_file.",
    "",
    "Ask me before saving over anything that is already filled.",
  ].join("\n");
}

// One video, start to finish, in a creator's session (the start guide's "Make your first video").
// A creator's token has no script tools (creators.rules.ts, CREATOR_TOOLS), so the script is
// written in the chat and agreed there before anything is recorded.
export function videoPrompt(project: string, name: string): string {
  return [
    "Connect to the videos-factory MCP server and call get_started.",
    "",
    `Make one complete video for my project "${name}". Project ID: ${project}`,
    "",
    "Work in this order:",
    "1. Call get_production_brief for the project and follow it exactly: its style, voice, length and instructions are binding. Read the production workflow skill with get_skill.",
    "2. Call list_videos for the project so the topic does not repeat. Propose two or three topics and let me pick.",
    "3. Write the script here in the chat, to the project's length and rules. Wait for my yes before recording; change it as I ask.",
    "4. Make the voiceover with generate_voiceover, using the approved text word for word.",
    "5. Build the video in the project's style and register it with add_video, with its captions for each platform.",
    "",
    "At the end, tell me the video's title and that it is waiting for my review on the Videos page. Do not schedule or post it.",
  ].join("\n");
}

export function workPrompt(project: string, name: string): string {
  return [
    "Connect to the videos-factory MCP server and call get_started.",
    "",
    `I am working on the project "${name}". Project ID: ${project}`,
    "",
    "Call get_project with that ID and tell me in a few lines where it stands. Then wait for what I want to do.",
  ].join("\n");
}
