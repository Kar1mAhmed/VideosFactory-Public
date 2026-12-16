// The words for each kind of component, and the ready requests a person copies to Claude.
import { COMPONENT_KINDS, type ComponentView } from "../../../../shared/contracts/components";

const KIND_WORDS: Record<string, string> = {
  character: "Character",
  set: "Set",
  prop: "Prop",
  camera: "Camera",
  type: "Text treatment",
  effect: "Effect",
  audio: "Audio",
  helper: "Helper",
};

export const kindLabel = (k: string) => KIND_WORDS[k] ?? k;
export const KIND_OPTIONS = COMPONENT_KINDS.map((k) => ({ value: k, label: kindLabel(k) }));

/** "3 videos", "Not used yet". */
export const usedText = (n: number) => (n ? `${n} video${n === 1 ? "" : "s"}` : "Not used yet");

/** What a person pastes into a Claude session. The bracketed part is theirs to fill in. */
export const componentPrompts = (c: ComponentView) => [
  {
    label: "Use",
    text: `In VideosFactory, use the component ${c.slug} ("${c.name}") in the next video of ${c.projectName ?? "its project"}: [what it should do there]. Open it with get_component, read its COMPONENT.md and fetch it.`,
  },
  {
    label: "Change",
    text: `In VideosFactory, change the component ${c.slug} ("${c.name}"): [what to add or change]. Open it with get_component, keep the calls of existing videos working, and save the result as a new version with save_component.`,
  },
];
