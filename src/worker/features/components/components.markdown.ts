// What Claude is told about components, written by code into get_started, every production brief
// and the component tools, so it reaches a session even when the editable instructions change.
// The Components skill has the method.
import type { ComponentView } from "../../../../shared/contracts/components";
import type { Env } from "../../platform/env";
import { countSavedComponents, listComponents } from "./components.service";
import { componentView } from "./components.view";

/** End a note with a full stop, so several notes read as sentences on one line. */
const stop = (s: string) => (/[.!?؟]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);

export const componentLine = (c: ComponentView, withProject = false) =>
  `- \`${c.slug}\` **${c.name}** (${[c.kind, withProject ? (c.projectName ?? "") : "", `v${c.version}`, c.uses ? `used in ${c.uses} video${c.uses === 1 ? "" : "s"}` : "not used yet", c.status === "retired" ? "retired" : ""].filter(Boolean).join(", ")}): ${stop(c.summary)}${
    c.useWhen ? ` Use when: ${stop(c.useWhen)}` : ""
  }${c.avoidWhen ? ` Not for: ${stop(c.avoidWhen)}` : ""}`;

export const COMPONENT_RULE =
  "Reusable code lives in the component library, stored with the dashboard so every session on every machine has it. It is not kept in a video's folder and not in git. A component belongs to one project. Every project has its own style, characters and look, so a video uses only its own project's components: never fetch, copy or imitate a piece of another project. Before you build a character, a set, a prop, an effect, a type treatment or a helper, read the catalogue below and look further with `search_components` for the project; open a candidate with `get_component` (its COMPONENT.md and its preview picture) and fetch it with the command it returns. A component marked **Always use** is binding: the channel shows that piece the same way in every video, so use it and do not redraw it. Every other component is an offer, never a duty: use it when it fits the shot as it is or through its props, extend it when it nearly fits, and build new when it does not. Never bend a scene to fit a component, and reuse building blocks, not shots: a video made of the same pieces staged the same way as the last one is a repeat. Where the project's instructions say what must change from video to video, they win. Save a piece with `save_component` in three cases only: it is part of the channel's identity (save it with the first video), you are about to build or copy it for the second time, or it is a costly rig or engine that is not tied to one script. A one-off subject, a whole scene and anything bound to one script's timing stay in the video's source package. The Components skill (`get_skill` with `components`) has the tests, the build contract and the steps.";

/** This project's components, as a compact catalogue. No code: `get_component` opens one. */
export async function componentCatalogue(env: Env, projectId: string): Promise<string> {
  const all = (await listComponents(env, { projectId })).map(componentView);
  const out = [`## Components\n\n${COMPONENT_RULE}`];
  if (!all.length) {
    out.push(
      "### Catalogue\n\nNothing is saved for this project yet. Earlier videos' pieces are in their source packages: `list_video_sources` with `query` finds them, and the first one you take for a second video is the one to save as a component.",
    );
    return out.join("\n\n");
  }
  const group = (title: string, list: ComponentView[]) => (list.length ? out.push(`### ${title}\n\n${list.map((c) => componentLine(c)).join("\n")}`) : 0);
  group(
    "Always use (set by a person)",
    all.filter((c) => c.alwaysUse),
  );
  group(
    "Use when it fits",
    all.filter((c) => !c.alwaysUse),
  );
  return out.join("\n\n");
}

/** One line for get_started: how much is on the shelf. */
export async function componentLibrarySection(env: Env): Promise<string> {
  const n = await countSavedComponents(env);
  return `## Components\n\n${COMPONENT_RULE}\n\n${n} component${n === 1 ? " is" : "s are"} saved in total. Each belongs to one project, and a project's brief lists its own.`;
}
