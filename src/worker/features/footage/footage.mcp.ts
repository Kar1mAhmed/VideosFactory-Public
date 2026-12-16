// MCP tools of footage: generated footage jobs: stills, takes and their files. Listed in mcp/registry.ts.
import { N, S, obj } from "../../mcp/schema";
import type { Tool } from "../../mcp/types";
import type { Env } from "../../platform/env";
import { text } from "../../platform/validate";
import { findProject } from "../projects";
import { modalCredits, modalCreditsMarkdown } from "../settings";
import type { FootageJobRow } from "./footage.repo";
import { jobFiles } from "./footage.rules";
import { footageLink, listFootageJobs, startFootageJob, waitForFootage } from "./footage.service";

/** Markdown for a job: status, files and the download commands. */
async function footageMarkdown(env: Env, row: FootageJobRow, origin: string | undefined): Promise<string> {
  const files = jobFiles(row);
  const where = row.kind === "stills" ? "stills" : "clips";
  const head = [
    `# Footage job \`${row.id}\` (${row.kind})${row.title ? `: ${row.title}` : ""}`,
    `- Status: **${row.status}**${row.account ? ` on Modal account ${row.account}` : ""}; ${files.length} of ${row.expected} files${row.error ? `\n- Error: ${row.error}` : ""}`,
  ];
  if (row.status === "running" || row.status === "queued") {
    head.push(
      row.kind === "stills"
        ? "- Still running (about 1-2 minutes plus start-up). Call get_footage again with wait_seconds 25."
        : `- Still running (about 1 minute a clip plus start-up, so about ${Math.ceil(row.expected * 1.2 + 3)} minutes). Call get_footage again with wait_seconds 25; the files that are ready can be downloaded already.`,
    );
  }
  if (files.length && origin) {
    const lines = await Promise.all(
      files.map(async (f) => `curl -fsSL -o "${where}/${f.name}" "${await footageLink(env, { origin, purpose: "get", job: row.id, file: f.name })}"`),
    );
    head.push(`\n## Download into projects/<nn>-<name>/ (links last 2 hours)\n\n\`\`\`bash\nmkdir -p ${where}\n${lines.join("\n")}\n\`\`\``);
    if (row.kind === "stills" && row.status === "ready")
      head.push(`Look at every still, pick one per shot, then call generate_takes with \`stills_job: "${row.id}"\`.`);
  }
  return head.join("\n");
}

export const footageTools: Tool[] = [
  {
    name: "generate_stills",
    description:
      "Make candidate stills on the team's image model (FLUX 3 Klein on Modal by default, 896x1600 portrait), every shot at every seed, named <shot>-s<seed>.png. For any video whose pictures are generated, fully or in part (the project's Visuals setting; refused when it is code). Returns at once with a job id; then call get_footage with wait_seconds 25 until it is ready (about 1-3 minutes) and download the stills. Read the Generated footage skill first.",
    inputSchema: obj(
      {
        project: S("Project id, slug or name"),
        title: S("Short note, e.g. 'drowned chapel, moth, lighthouse'"),
        look: S(
          "The look added after every shot prompt: the style's look (its Generated footage section, or for Dark Dream `look` in projects/09-dark-dream/plan.json). Keep it the same for every video of a series unless a person asks for another look.",
        ),
        shots: {
          type: "object",
          additionalProperties: { type: "string" },
          description:
            'One entry per place: {"<shot name>": "<concrete description of the still>"}. Names are lowercase with hyphens. At most 40 stills per job (shots x seeds).',
        },
        seeds: { type: "array", items: { type: "integer" }, description: "Seeds per shot. Default [11, 22, 33, 44]." },
        model: {
          type: "string",
          enum: ["flux", "zimage"],
          description:
            "flux (default): FLUX 3 Klein, follows counts, 3D and style prompts well. zimage: Z-Image Turbo, only to keep the look of a series made on it (Dark Dream).",
        },
      },
      ["project", "look", "shots"],
    ),
    run: async (env, a, actor) => {
      const row = await startFootageJob(
        env,
        { kind: "stills", project: a.project, fields: { title: a.title, look: a.look, shots: a.shots, seeds: a.seeds, model: a.model } },
        actor,
      );
      return `Started stills job \`${row.id}\` (${row.expected} stills) on Modal account ${row.account ?? "?"}.\n\nNext: call \`get_footage\` with \`{"job": "${row.id}", "wait_seconds": 25}\` until it says ready.`;
    },
  },
  {
    name: "generate_takes",
    description:
      "Animate picked stills into clips on the team's video models (Wan 2.2 on Modal), for generated footage (Generated footage skill). Each take starts on one still from a stills job; a take with two prompts is one continuous shot (the second clip starts on the first clip's last frame). Each take is calm (default: steady camera, only ambient motion; 5.04 s at 24 fps) or action (something happens: a door opens, hands move, someone walks; 5.06 s at 16 fps). Clips are named <take>-<k>.mp4, about 1 minute each. Returns at once; then call get_footage with wait_seconds 25 until ready.",
    inputSchema: obj(
      {
        project: S("Project id, slug or name"),
        title: S("Short note"),
        stills_job: S("The stills job (ftg_...) the stills come from"),
        motion_look: S(
          "Added after every take prompt: the style's motion look (for Dark Dream `motion_look` in projects/09-dark-dream/plan.json). The service also adds a steady-camera instruction to every calm take.",
        ),
        takes: {
          type: "object",
          description:
            'One entry per take: {"<take name>": {"still": "<shot>-s<seed>.png", "prompts": ["<what happens in the shot>", "<the same scene going on>"], "seed": 7, "motion": "calm" | "action"}}. motion defaults to calm; use action when the shot needs a real action (write it as a plain physical action: "the gloved hand pushes the door and it swings open"). 1-3 prompts per take, at most 6 takes and 12 clips per job.',
        },
        seed: { type: "integer", description: "Default seed for every take. Default 7. Change it to get a different result from the same still." },
        draft: {
          type: "boolean",
          description: "A cheap low-quality preview (1 s clips, 8 steps) to check that the motion works. Not for the final video. Default false.",
        },
      },
      ["project", "stills_job", "motion_look", "takes"],
    ),
    run: async (env, a, actor) => {
      const row = await startFootageJob(
        env,
        {
          kind: "takes",
          project: a.project,
          fields: { title: a.title, stills_job: a.stills_job, motion_look: a.motion_look, takes: a.takes, seed: a.seed, draft: a.draft },
        },
        actor,
      );
      return `Started takes job \`${row.id}\` (${row.expected} clips, about ${Math.ceil(row.expected * 1.2 + 3)} minutes) on Modal account ${row.account ?? "?"}.\n\nNext: call \`get_footage\` with \`{"job": "${row.id}", "wait_seconds": 25}\` until it says ready.`;
    },
  },
  {
    name: "get_footage",
    description:
      "A footage job (stills or takes): its status and download commands for the files made so far. Pass wait_seconds to wait for a running job. Without a job id, lists the project's recent footage jobs.",
    inputSchema: obj({
      job: S("Footage job id (ftg_...)"),
      project: S("Project id, slug or name: list its recent jobs"),
      wait_seconds: N("Wait up to this many seconds (0-25) for a running job. Default 0."),
    }),
    run: async (env, a, actor) => {
      const id = text(a.job, 60);
      if (!id) {
        const project = await findProject(env, a.project);
        const jobs = await listFootageJobs(env, project.id);
        if (!jobs.length) return `No footage jobs in ${project.name} yet.`;
        return jobs
          .map(
            (j) =>
              `- \`${j.id}\` ${j.kind}, ${j.status}, ${jobFiles(j).length}/${j.expected} files, ${j.created_at.slice(0, 16)}${j.title ? `: ${j.title}` : ""}`,
          )
          .join("\n");
      }
      return footageMarkdown(env, await waitForFootage(env, id, Number(a.wait_seconds) || 0), actor.origin);
    },
  },
  {
    name: "get_modal_credit",
    description:
      "Each Modal account's usage this month, read from Modal now: credit used, credit left, when it was read, and which accounts are low, out or unreadable. Call it before generate_stills or generate_takes, and before a large batch: an account with less than $1 left, or whose usage cannot be read, takes no jobs, and a batch should fit in what is left. The team sees the same table on Settings, Configuration.",
    inputSchema: obj({}),
    run: async (env) => modalCreditsMarkdown(await modalCredits(env, { refresh: true })),
  },
];
