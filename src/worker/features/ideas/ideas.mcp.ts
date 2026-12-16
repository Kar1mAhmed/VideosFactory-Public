// MCP tools for the ideas board: reels someone saw and wants made later. Claude reads an
// idea, claims it for the person it works for, leaves notes, marks it done, and adds new
// ideas the person shows it. Listed in mcp/registry.ts.
import { MAX_IDEA_IMAGES } from "../../../../shared/contracts/ideas";
import { toBase64 } from "../../mcp/format";
import { S, obj } from "../../mcp/schema";
import type { Content, Tool } from "../../mcp/types";
import type { Env } from "../../platform/env";
import { text } from "../../platform/validate";
import { signLink } from "../settings";
import { readIdeaPicture } from "./ideas.files";
import { ideaLine, ideaMarkdown } from "./ideas.markdown";
import { STATUS_WORD } from "./ideas.rules";
import { addIdeaNote, changeIdeaStatus, createIdea, getIdeaRow, ideaPerson, listIdeas, loadIdea, setIdeaStatus, updateIdea } from "./ideas.service";
import { ideaDetailView, ideaView } from "./ideas.view";

const IDEA = S('The idea\'s number, e.g. "12" or "#12"');
const MAX_INLINE = 3 * 1024 * 1024; // pictures bigger than this are given as a link, not shown inline
const SHOWN = 4;

const uploadHelp = async (env: Env, origin: string, ideaId: string, have: number) => {
  const url = await signLink(env, { origin: origin, purpose: "put", id: ideaId, minutes: 120, path: "ideas" });
  return `To add pictures (screenshots of the reel, JPG, PNG or WebP, at most 3 MB each: resize a larger one to 2560 px on its longest side first; an idea holds ${MAX_IDEA_IMAGES}, it has ${have}), send each file to this link. Add \`&cover=1\` to make one the cover; the first picture is the cover by default. The link works for two hours.\n\n\`\`\`bash\ncurl -fsS -X PUT -H "Content-Type: image/jpeg" --data-binary @"path/to/screenshot.jpg" "${url}"\n\`\`\``;
};

export const ideaTools: Tool[] = [
  {
    name: "list_ideas",
    description:
      "List the team's ideas board: reels someone saw and wants made later, newest first, with number, status, who is working on each, and the link. Filter by status or words, or `mine` for the ideas the person you work for has claimed. Open one with get_idea.",
    inputSchema: obj({
      status: { type: "string", enum: ["open", "in_progress", "done", "dropped"], description: "Only ideas with this status. Default: all except dropped." },
      query: S("Words to find in the title, description, tags, link or result"),
      mine: { type: "boolean", description: "Only ideas the person you work for is working on" },
    }),
    run: async (env, a, actor) => {
      const status = text(a.status, 20) || undefined;
      const assignee = a.mine === true ? (await ideaPerson(env, actor)).id : undefined;
      let ideas = (await listIdeas(env, { status, query: text(a.query, 200) || undefined, assignee })).map(ideaView);
      if (!status) ideas = ideas.filter((i) => i.status !== "dropped");
      if (!ideas.length) return "No ideas match. Add one with add_idea when the person shows you a reel worth keeping.";
      const counts = (["open", "in_progress", "done"] as const).map((s) => `${ideas.filter((i) => i.status === s).length} ${STATUS_WORD[s]}`).join(", ");
      return `${ideas.length} ${status ? `${STATUS_WORD[status as keyof typeof STATUS_WORD] ?? status} ` : ""}idea${ideas.length === 1 ? "" : "s"}${status ? "" : ` (${counts}; dropped ones hidden)`}:\n\n${ideas.slice(0, 100).map(ideaLine).join("\n")}${ideas.length > 100 ? `\n\n…and ${ideas.length - 100} more; narrow with query or status.` : ""}`;
    },
  },
  {
    name: "get_idea",
    description:
      "Open one idea: its description, link, status, who is working on it, what it became, the thread of notes, and its pictures (the cover first, shown to you; larger ones as download links). Read it in full before you claim or work on it.",
    inputSchema: obj({ idea: IDEA }, ["idea"]),
    run: async (env, a, actor) => {
      const loaded = await loadIdea(env, await getIdeaRow(env, a.idea));
      const d = ideaDetailView(loaded);
      const images = loaded.images;
      const keys = new Map(images.map((r) => [r.id, r.file_key]));
      const origin = actor.origin ?? "";
      const ordered = [...d.images].sort((x, y) => (x.id === d.idea.coverId ? -1 : y.id === d.idea.coverId ? 1 : x.position - y.position));
      const out: Content[] = [{ type: "text", text: ideaMarkdown(d) }];
      const links: string[] = [];
      let shown = 0;
      for (const img of ordered) {
        const label = `${img.id === d.idea.coverId ? "Cover" : "Picture"}${img.caption ? ` (${img.caption})` : ""}${img.width && img.height ? `, ${img.width}×${img.height}` : ""}`;
        const key = keys.get(img.id);
        const bytes = key && shown < SHOWN && img.size <= MAX_INLINE && img.contentType !== "image/svg+xml" ? await readIdeaPicture(env, key) : null;
        if (bytes) {
          out.push({ type: "text", text: label }, { type: "image", data: toBase64(bytes), mimeType: img.contentType });
          shown++;
        } else links.push(`- ${label}: ${await signLink(env, { origin: origin, purpose: "get", id: img.id, minutes: 120, path: "idea-images" })}`);
      }
      if (links.length) out.push({ type: "text", text: `More pictures (links work for two hours):\n${links.join("\n")}` });
      if (!d.images.length) out.push({ type: "text", text: "No pictures yet." });
      return out;
    },
  },
  {
    name: "add_idea",
    description:
      "Add a reel to the ideas board when the person shows you one worth making something like later. Give a short title, the link, and a description of what makes it worth copying (the look, the motion, the format, the hook) in your own words. A YouTube link gets its thumbnail as the cover by itself; for other platforms upload screenshots with the command it returns.",
    inputSchema: obj(
      {
        title: S('Short title, e.g. "Clay-animation money facts"'),
        url: S("The reel's link"),
        description: S("What it is and what is worth copying: look, motion, format, hook, sound. Plain sentences."),
        tags: { type: "array", items: { type: "string" }, description: "A few words to find it by, e.g. style, 3d, horror, facts" },
        note: S("Anything else worth keeping, added as the first note in its thread"),
      },
      ["title"],
    ),
    run: async (env, a, actor) => {
      const row = await createIdea(env, { title: a.title, url: a.url, description: a.description, tags: a.tags }, actor);
      if (text(a.note, 4000)) await addIdeaNote(env, row.id, text(a.note, 4000), actor);
      return `Added idea **#${row.number} ${row.title}**${row.image_count ? " with the YouTube thumbnail as its cover" : ""}. It is open for anyone to take.\n\n${await uploadHelp(env, actor.origin ?? "", row.id, row.image_count)}`;
    },
  },
  {
    name: "claim_idea",
    description:
      "Claim an idea before you start work on it: it moves to in progress under the name of the person you work for, so nobody else starts the same thing. Refused if someone else is working on it; then tell the person and leave a note instead. Claiming again is harmless.",
    inputSchema: obj({ idea: IDEA, note: S("What you are about to do, added to the thread") }, ["idea"]),
    run: async (env, a, actor) => {
      const row = await changeIdeaStatus(env, { ref: a.idea, action: "claim", note: text(a.note, 4000) || undefined }, actor);
      return `Idea #${row.number} ${row.title} is in progress${row.assignee_name ? ` under ${row.assignee_name}` : ""}. Leave what you learn with add_idea_note, and mark it done with set_idea_status when it has become something.`;
    },
  },
  {
    name: "set_idea_status",
    description:
      "Move an idea on. `done`: it became something; say what in `result` (a style slug, a project, a video id or a link). `open`: release an idea you claimed but will not finish, or reopen a done or dropped one. `dropped`: not worth making; `reason` is required. Only the person working on an idea (or an admin in the dashboard) may release, finish or drop it.",
    inputSchema: obj(
      {
        idea: IDEA,
        status: { type: "string", enum: ["open", "done", "dropped"] },
        result: S('For done: what it became, e.g. "style dark-dream, video vid_igjxa0fgagiexo"'),
        reason: S("For dropped: why, in one line"),
        note: S("Anything to add to the thread"),
      },
      ["idea", "status"],
    ),
    run: async (env, a, actor) => {
      const row = await setIdeaStatus(
        env,
        {
          ref: a.idea,
          status: text(a.status, 20),
          result: text(a.result, 400) || undefined,
          reason: text(a.reason, 400) || undefined,
          note: text(a.note, 4000) || undefined,
        },
        actor,
      );
      return `Idea #${row.number} ${row.title} is now ${STATUS_WORD[row.status]}${row.result && row.status === "done" ? `: ${row.result}` : ""}.`;
    },
  },
  {
    name: "add_idea_note",
    description:
      "Add a note to an idea's thread: what you tried, what worked, what the tools could not do, a hand-over for the next person. Anyone may add notes, also to ideas someone else is working on.",
    inputSchema: obj({ idea: IDEA, note: S("The note, in plain sentences") }, ["idea", "note"]),
    run: async (env, a, actor) => {
      const row = await getIdeaRow(env, a.idea);
      await addIdeaNote(env, row.id, text(a.note, 4000), actor);
      return `Noted on idea #${row.number}.`;
    },
  },
  {
    name: "update_idea",
    description:
      "Fix an idea's title, link, description or tags, or record what it became (`result`), without changing its status. Returns a fresh link for adding pictures.",
    inputSchema: obj(
      {
        idea: IDEA,
        title: S("New title"),
        url: S("New link"),
        description: S("New description, in full"),
        tags: { type: "array", items: { type: "string" } },
        result: S("What it became"),
      },
      ["idea"],
    ),
    run: async (env, a, actor) => {
      const patch: Record<string, unknown> = {};
      for (const k of ["title", "url", "description", "tags", "result"]) if (a[k] !== undefined) patch[k] = a[k];
      const row = await updateIdea(env, a.idea, patch);
      return `Saved idea #${row.number} ${row.title}.\n\n${await uploadHelp(env, actor.origin ?? "", row.id, row.image_count)}`;
    },
  },
];
