// MCP prompts: ready-made openers a person can pick in a Claude client (prompts/list, prompts/get).
import { scriptPrompt, setupPrompt } from "../../../shared/domain/prompts";

export const prompts = [
  {
    name: "setup_project",
    title: "Set up a project",
    description: "Claude interviews you about a channel and fills in the project: concept, audience, tone, topics, instructions and voice.",
    arguments: [{ name: "project", description: "Project id, slug or name. Leave empty to create a new one.", required: false }],
    text: (a: Record<string, string>) => setupPrompt(a.project ?? ""),
  },
  {
    name: "script_work",
    title: "Do the queued script work",
    description: "Claude reads the project's Scripts tab: your requests, your comments and the approved scripts, and does what is waiting.",
    arguments: [{ name: "project", description: "Project id, slug or name", required: true }],
    text: (a: Record<string, string>) => scriptPrompt("queue", a.project ?? "", a.project ?? ""),
  },
  {
    name: "write_scripts",
    title: "Write scripts for review",
    description: "Claude writes new scripts for a project. You review them on the Scripts tab before anything is recorded.",
    arguments: [
      { name: "project", description: "Project id, slug or name", required: true },
      { name: "count", description: "How many scripts. Default 5.", required: false },
      { name: "brief", description: "Topics or angle, if you have any", required: false },
    ],
    text: (a: Record<string, string>) => scriptPrompt("write", a.project ?? "", a.project ?? "", { count: Number(a.count) || 5, brief: a.brief }),
  },
  {
    name: "apply_script_feedback",
    title: "Apply my script comments",
    description: "Claude revises the scripts you commented on and turns general notes into project rules.",
    arguments: [{ name: "project", description: "Project id, slug or name", required: true }],
    text: (a: Record<string, string>) => scriptPrompt("feedback", a.project ?? "", a.project ?? ""),
  },
  {
    name: "produce_approved_scripts",
    title: "Produce the approved scripts",
    description: "Claude makes the voiceover and the video for every approved script.",
    arguments: [{ name: "project", description: "Project id, slug or name", required: true }],
    text: (a: Record<string, string>) => scriptPrompt("produce", a.project ?? "", a.project ?? ""),
  },
  {
    name: "make_video",
    title: "Make a video",
    description: "Claude reads the project's brief and makes one video for it.",
    arguments: [
      { name: "project", description: "Project id, slug or name", required: true },
      { name: "topic", description: "What the video is about. Leave empty to have Claude propose topics.", required: false },
    ],
    text: (a: Record<string, string>) =>
      [
        "Call get_started on the videos-factory MCP server, then get_production_brief for this project and read all of it.",
        "",
        `Project: ${a.project ?? ""}`,
        a.topic
          ? `Topic: ${a.topic}`
          : "No topic yet: call get_script_work for the project. If an approved script is waiting, make that one. Otherwise call list_scripts and list_videos and propose three topics it has not covered, and wait for my pick.",
        "",
        "Follow the production workflow skill. A new script goes to the Scripts tab with add_scripts for my review before any voiceover; an approved one is used as it is.",
      ].join("\n"),
  },
];
