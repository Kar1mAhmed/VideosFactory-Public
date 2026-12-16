// How a project's pictures are made. Used by the Worker (the brief, the footage
// tools) and by the dashboard (project settings), so both agree.
//
// code:      drawn and animated in Remotion on the person's own PC (the usual way).
// generated: images and video clips made on the team's Modal models (generate_stills,
//            generate_takes), then edited and finished in Remotion. The Generated
//            footage skill is the method.
// mixed:     a Remotion video that uses generated stills or clips where drawing would
//            fall short (a real-looking place, a moving scene behind the graphics).
// auto:      Claude follows the project's style (a style built on generated footage,
//            such as Dark Dream, means generated; otherwise code) and asks the person
//            when it is unclear.

export const VISUALS = ["auto", "code", "generated", "mixed"] as const;
export type Visuals = (typeof VISUALS)[number];

export const VISUALS_LABEL: Record<Visuals, string> = {
  auto: "Let Claude decide from the style",
  code: "Drawn in code (Remotion)",
  generated: "Generated footage (Modal)",
  mixed: "Code with generated shots",
};

export const VISUALS_HELP: Record<Visuals, string> = {
  auto: "Claude follows the style. A style made of generated footage, like Dark Dream, uses Modal; others are drawn in code. Claude asks when it is unclear.",
  code: "Everything is drawn and animated in Remotion on the PC of whoever makes the video. No image or video models.",
  generated: "Every shot is an image and video clip made on the team's Modal models, then edited and finished in Remotion. Uses the team's Modal credit.",
  mixed: "A Remotion video that uses generated images or clips only where drawing falls short. Uses some Modal credit.",
};

/** Whether a value is one of the Visuals choices. */
export const isVisuals = (v: unknown): v is Visuals => (VISUALS as readonly unknown[]).includes(v);

export const visualsOf = (settings: { visuals?: unknown } | null | undefined): Visuals => (isVisuals(settings?.visuals) ? settings.visuals : "auto");

/** Whether this project may start footage jobs on Modal. */
export const mayGenerate = (v: Visuals) => v !== "code";

/** The line in a project's brief that tells Claude how to make the pictures. */
export function visualsBrief(v: Visuals, styleName: string | null): string {
  switch (v) {
    case "code":
      return "- Visuals: **drawn in code**. Build every shot in Remotion. Do not use `generate_stills` or `generate_takes` for this project; if a video seems to need generated footage, ask a person to change the project's Visuals setting.";
    case "generated":
      return "- Visuals: **generated footage on Modal**. Make every shot with `generate_stills` and `generate_takes` by the Generated footage skill, then edit and finish it in Remotion by the style.";
    case "mixed":
      return "- Visuals: **code with generated shots**. Build the video in Remotion; make a still or clip with `generate_stills` / `generate_takes` (Generated footage skill) only where drawing would fall short, and keep the count small.";
    default:
      return `- Visuals: **Claude decides from the style**${styleName ? ` (${styleName})` : ""}. If the style is built on generated footage (its method or components name generate_stills / generate_takes or services/footage), follow the Generated footage skill; otherwise draw in code. When unsure, ask the person which they want before generating anything.`;
  }
}
