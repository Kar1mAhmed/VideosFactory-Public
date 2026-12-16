// The start guide as data: the eight steps from an empty account to a first posted video, and
// which of them are done, read from what the person already has. Pure: the Start here page and the
// banner on Projects pass in what they loaded (hooks.ts).

export const GUIDE_STEPS = ["claude", "style", "project", "setup", "channels", "video", "review", "publish"] as const;
export type GuideStepId = (typeof GUIDE_STEPS)[number];

/** done: finished. current: the next thing to do. todo: later. blocked: waits on the team (Claude is off). */
export type GuideStepState = "done" | "current" | "todo" | "blocked";

export interface GuideFacts {
  /** Whether Claude is on for the person; always on for the team. */
  claudeAccess: boolean;
  /** Their live Claude tokens. */
  tokens: number;
  /** Library styles they made (a copy of a team style counts). */
  ownStyles: number;
  /** The project the guide follows, or null before the first one. */
  project: { styleId: string | null } | null;
  /** How much of that project is filled in. */
  setup: { done: number; total: number } | null;
  /** Its connected channels. */
  channels: number;
  /** Its videos; those approved or published; those posted, uploading or scheduled anywhere. */
  videos: number;
  approved: number;
  sent: number;
}

export interface GuideStep {
  id: GuideStepId;
  state: GuideStepState;
}

export interface GuideProgress {
  steps: GuideStep[];
  done: number;
  total: number;
  /** The next step to do, or null when every step that can be done is done. */
  current: GuideStepId | null;
  /** Every step is done. */
  finished: boolean;
}

/** The steps that cannot start until an admin turns Claude on for a creator. */
const NEEDS_CLAUDE: readonly GuideStepId[] = ["claude", "video"];

export function isStepDone(id: GuideStepId, f: GuideFacts): boolean {
  switch (id) {
    case "claude":
      return f.tokens > 0;
    case "style":
      return f.ownStyles > 0 || Boolean(f.project?.styleId);
    case "project":
      return f.project !== null;
    case "setup":
      return f.setup !== null && f.setup.done >= f.setup.total;
    case "channels":
      return f.channels > 0;
    case "video":
      return f.videos > 0;
    case "review":
      return f.approved > 0;
    case "publish":
      return f.sent > 0;
  }
}

/** Every step's state. The current step is the first one not done that the person can do now. */
export function guideProgress(f: GuideFacts): GuideProgress {
  let current: GuideStepId | null = null;
  const steps = GUIDE_STEPS.map((id): GuideStep => {
    if (isStepDone(id, f)) return { id, state: "done" };
    if (!f.claudeAccess && NEEDS_CLAUDE.includes(id)) return { id, state: "blocked" };
    if (current === null) {
      current = id;
      return { id, state: "current" };
    }
    return { id, state: "todo" };
  });
  const done = steps.filter((s) => s.state === "done").length;
  return { steps, done, total: steps.length, current, finished: done === steps.length };
}

/** The step a `?step=` value names, or null for anything else. */
export const stepFromUrl = (value: string): GuideStepId | null => GUIDE_STEPS.find((s) => s === value) ?? null;
