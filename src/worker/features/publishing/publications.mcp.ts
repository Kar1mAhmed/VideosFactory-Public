// MCP tools of publishing: a session schedules a registered video to the project's channels the
// way a person does on the Publishing page (same publication rows, posted by the publish cron),
// lists what is scheduled, and moves or cancels a queued post. Approving and posting to a RED
// channel need a person's words from the chat. Listed in mcp/registry.ts.
import { S, obj } from "../../mcp/schema";
import type { Tool } from "../../mcp/types";
import { text } from "../../platform/validate";
import { findProject } from "../projects";
import { teamTimeLabel } from "./publications.rules";
import type { PublicationRow } from "./publications.service";
import { approvalFrom, cancelPublication, listPublications, redOverrideFrom, reschedulePublication, scheduleVideo } from "./schedule.service";

const TIME =
  'When to post. A wall time such as "2026-12-12T20:00" is read in time_zone (default Africa/Cairo, the team\'s time); an ISO time with an offset or Z ("2026-12-12T18:00Z") is taken as is; "now" is the current time (schedule_video uploads a "now" slot during the call; a publication moved to "now" is posted by the cron within 5 minutes). Stored in UTC.';
const ZONE = S("IANA time zone for a wall time, e.g. Africa/Cairo (the default).");
const OVERRIDE = {
  override_red_health: {
    type: "boolean",
    description:
      "Post to a channel whose health is RED anyway. Only when the person said so in this chat after you told them why it is red. Recorded in the video's history.",
  },
  override_reason: S("The person's own words asking to post despite RED. Required with override_red_health."),
};

const line = (p: PublicationRow & { video_title?: string }) =>
  `- \`${p.id}\` ${p.video_title ? `**${p.video_title}** (\`${p.video_id}\`) → ` : ""}${p.platform} · ${p.account_name || p.account_id}: **${p.status}**` +
  (p.status === "posted"
    ? ` ${teamTimeLabel(p.posted_at)}${p.platform_url ? ` · ${p.platform_url}` : ""}${p.views != null ? ` · ${p.views} views` : ""}`
    : ` for ${teamTimeLabel(p.scheduled_for)}`) +
  (p.status === "failed" && p.error ? ` · error: ${p.error}` : "");

const warningBlock = (warnings: string[]) =>
  warnings.length ? `\n\n**Channel health warnings (tell the person):**\n${warnings.map((w) => `- ${w}`).join("\n")}` : "";

export const publicationTools: Tool[] = [
  {
    name: "schedule_video",
    description:
      "Schedule (or post now) a registered video on its project's connected channels, exactly as a person does with Schedule / Approve and schedule on the Publishing page: one publication per channel, posted by the dashboard within 5 minutes of its time; a slot for \"now\" is uploaded during the call (as the page's Post now), so the answer already says posted or failed. Posts are public. A TikTok channel is refused unless the person already chose this video's TikTok settings (audience, comments, Duet, Stitch, commercial content) in the dashboard's send dialog, which are then reused: TikTok forbids an app choosing them, so never pick them for the person; send them to the link in the refusal and schedule the other channels. Checks each channel's health first (as get_channel_health): RED is refused unless the person overrides it in chat; AMBER is scheduled and its warnings returned. A video in review must be approved: pass approved_by_person only when the person asked you in this chat to approve it, with their words. Never approve or override on your own judgement.",
    inputSchema: obj(
      {
        video: S("Video id (vid_…)."),
        slots: {
          type: "array",
          description: "One entry per channel.",
          items: obj(
            {
              channel: S(
                'The channel: its id (social account id, from get_channel_health) or a platform name ("youtube", "tiktok", "instagram", "facebook") when the project has one connected channel there.',
              ),
              scheduled_for: S(TIME),
              time_zone: ZONE,
              privacy: { type: "string", enum: ["public"], description: "Always public: the dashboard posts nothing else." },
            },
            ["channel", "scheduled_for"],
          ),
        },
        approved_by_person: {
          type: "boolean",
          description:
            "Approve the video (review → approved) as part of scheduling. Only when a person asked for it in this chat. Recorded in the video's history.",
        },
        approval_reason: S("The person's own words asking you to approve it. Required with approved_by_person."),
        ...OVERRIDE,
      },
      ["video", "slots"],
    ),
    run: async (env, a, actor) => {
      const r = await scheduleVideo(
        env,
        {
          videoId: text(a.video, 80),
          slots: a.slots,
          approve: approvalFrom(a.approved_by_person, a.approval_reason),
          redOverride: redOverrideFrom(a.override_red_health, a.override_reason),
        },
        actor,
      );
      return (
        `${r.approved ? `Approved **${r.video.title}** and scheduled` : `Scheduled **${r.video.title}**`} (\`${r.video.id}\`, now ${r.video.status}):\n` +
        r.publications.map((p) => line(p)).join("\n") +
        warningBlock(r.warnings) +
        "\n\nCheck progress with list_publications; move a queued post with reschedule_publication or drop it with cancel_publication."
      );
    },
  },
  {
    name: "list_publications",
    description:
      "What is scheduled, posting, posted or failed, for a project or one video: each publication's id, channel, status, time (Cairo and UTC), link and views once posted, and the error when it failed. Newest schedule first.",
    inputSchema: obj({
      project: S("Project id, slug or exact name."),
      video: S("Only this video's publications (vid_…)."),
      status: { type: "string", enum: ["queued", "posting", "posted", "failed", "skipped"], description: "Only publications in this state." },
      limit: { type: "integer", description: "How many, newest first. Default 50, at most 200." },
    }),
    run: async (env, a) => {
      const project = typeof a.project === "string" && a.project ? await findProject(env, a.project) : null;
      const rows = await listPublications(
        env,
        { projectId: project?.id, videoId: text(a.video, 80) || undefined, status: text(a.status, 20) || undefined },
        typeof a.limit === "number" ? a.limit : 50,
      );
      if (!rows.length) return "No publications match.";
      return `# Publications (${rows.length})\n\n${rows.map(line).join("\n")}`;
    },
  },
  {
    name: "reschedule_publication",
    description:
      "Move a queued publication to a new time (it has not started posting). Reads the channel's health again: RED is refused unless the person overrides it in chat; AMBER warnings are returned.",
    inputSchema: obj(
      {
        publication: S("Publication id (pub_…), from schedule_video or list_publications."),
        scheduled_for: S(TIME),
        time_zone: ZONE,
        ...OVERRIDE,
      },
      ["publication", "scheduled_for"],
    ),
    run: async (env, a, actor) => {
      const r = await reschedulePublication(
        env,
        {
          id: text(a.publication, 80),
          scheduledFor: typeof a.scheduled_for === "string" ? a.scheduled_for : "",
          timeZone: typeof a.time_zone === "string" ? a.time_zone : undefined,
          redOverride: redOverrideFrom(a.override_red_health, a.override_reason),
        },
        actor,
      );
      return `Rescheduled:\n${line(r.publication)}${warningBlock(r.warnings)}`;
    },
  },
  {
    name: "cancel_publication",
    description:
      "Cancel a queued (or failed) publication so it is not posted, like Cancel on the Publishing page. A post that is uploading or already live cannot be cancelled here; taking a live post down is done on the platform.",
    inputSchema: obj({ publication: S("Publication id (pub_…).") }, ["publication"]),
    run: async (env, a, actor) => {
      const p = await cancelPublication(env, text(a.publication, 80), actor);
      return `Cancelled \`${p.id}\` (${p.platform} · ${p.account_name || p.account_id}, was ${p.status} for ${teamTimeLabel(p.scheduled_for)}).`;
    },
  },
];
