// The words of the start guide: each step's name, what Cue (the guide's character) says about it,
// how to do it, a tip, and what Cue says once it is done. Keep them true to how the dashboard
// works: change them with the pages they point at.
import { plural } from "../../lib/format";
import type { IconName, TileColor } from "../../ui";
import type { GuideFacts, GuideStepId, GuideStepState } from "./guide-steps";

/** Cue's pose: waving hello, pointing at the next thing, thinking, holding the clapper, looking closely, cheering, or waiting. */
export type CueMood = "wave" | "point" | "think" | "action" | "look" | "cheer" | "wait";

export interface StepWords {
  title: string;
  icon: IconName;
  /** The colour of the tile Cue stands on (never sun: Cue is sun yellow). */
  tile: Exclude<TileColor, "sun">;
  mood: CueMood;
  /** What Cue says while the step is still to do. */
  say: string;
  how: string[];
  tip: string;
  /** What Cue says once it is done. */
  done: (f: GuideFacts) => string;
}

export const STEP_WORDS: Record<GuideStepId, StepWords> = {
  claude: {
    title: "Connect Claude",
    icon: "sparkle",
    tile: "lilac",
    mood: "wave",
    say: "Claude is your film crew: it writes, records and builds every video. First, give it a key to your dashboard.",
    how: [
      "Open the Claude page, name a new access token and press Create token. Copy it now: it is shown only once.",
      "Copy the command on that page, put your token in it and run it where you use Claude Code.",
      "Start the session with the first prompt on the same page.",
    ],
    tip: "Keep your token private, like a password. If it leaks, remove it on the Claude page and make a new one.",
    done: (f) => `Claude is connected. You have ${plural(f.tokens, "access token")}.`,
  },
  style: {
    title: "Choose a style",
    icon: "palette",
    tile: "coral",
    mood: "think",
    say: "A style is how every video looks and sounds: colours, fonts, drawing, motion and music. Find one you love.",
    how: [
      "Open Styles and look through the example frames.",
      "Open a style to read how it draws, moves and sounds.",
      "Want it a little different? Make your own copy of it and change what you like.",
    ],
    tip: "You choose the style when you create a project, and can switch it later on the project's Style tab.",
    done: () => "You have a style. Every video in your project will look like one hand made it.",
  },
  project: {
    title: "Create your project",
    icon: "folder",
    tile: "sky",
    mood: "point",
    say: "A project is one channel. Its name, language, style and settings live together, so every video fits.",
    how: [
      "Press New project.",
      "Give it a name and a language, and choose the style.",
      "Prefer to talk? Press Create with Claude: Claude asks you questions and creates it for you.",
    ],
    tip: "One project for each channel. Making a second channel later? Make a second project.",
    done: () => "Your project is ready.",
  },
  setup: {
    title: "Tell Claude about your channel",
    icon: "chat",
    tile: "mint",
    mood: "think",
    say: "Now tell Claude who the channel is for, how it sounds and what it talks about. You talk, Claude writes it down.",
    how: [
      "Copy the prompt below into your Claude session.",
      "Answer Claude's questions. It saves the concept, audience, tone, voice and branding as you agree on them.",
      "Come back here: the meter fills as each part is saved.",
    ],
    tip: "Not sure what to answer? Ask Claude for options and pick one. Every change is kept under Settings, History, and can be undone.",
    done: () => "Your project is fully set up. Claude knows your channel now.",
  },
  channels: {
    title: "Connect your channels",
    icon: "plug",
    tile: "lilac",
    mood: "point",
    say: "Where should your videos go? Sign in to YouTube, TikTok, Instagram or Facebook, so the dashboard can post for you.",
    how: [
      "Open your project's Distribution tab.",
      "For YouTube press Connect a channel I own; for TikTok, Instagram or Facebook press Connect with that platform. Sign in with the channel's own account.",
      "You come back to the dashboard, and the channel shows as connected.",
    ],
    tip: "Connect only accounts that are yours. You can add more channels at any time.",
    done: (f) => `${plural(f.channels, "channel")} connected. Your videos have somewhere to go.`,
  },
  video: {
    title: "Make your first video",
    icon: "film",
    tile: "coral",
    mood: "action",
    say: "Lights, camera, Claude! Paste this prompt into your Claude session. Claude shows you the script and waits for your yes.",
    how: [
      "Copy the prompt below into your Claude session.",
      "Pick a topic, read the script Claude writes, and say yes or ask for changes.",
      "Claude records the voice, builds the video and adds it to Videos.",
    ],
    tip: "Building a video takes Claude a while. Keep the session open until it says the video was added.",
    done: (f) => `${plural(f.videos, "video")} made. Time to watch.`,
  },
  review: {
    title: "Watch and approve",
    icon: "shieldCheck",
    tile: "sky",
    mood: "look",
    say: "Your video is in! Watch it like your audience would. Happy with it? Approve it. Not yet? Ask Claude to change it.",
    how: ["Open the video on the Videos page.", "Watch it, and read each platform's check on its Platforms tab.", "Set its status to Approved."],
    tip: "The checks warn you before a platform would refuse the video: length, size and captions.",
    done: (f) => `${plural(f.approved, "video")} approved and ready to go out.`,
  },
  publish: {
    title: "Publish",
    icon: "send",
    tile: "mint",
    mood: "cheer",
    say: "Last step: share it with the world! Post it now, or pick a time and the dashboard posts it for you.",
    how: [
      "Open your approved video and its Platforms tab.",
      "Press Send to channels and tick the channels to post to.",
      "Choose Post now or Schedule, then confirm.",
    ],
    tip: "A post that fails says why in plain words, with Try again.",
    done: () => "Your first video is out. You are a creator!",
  },
};

/** What a step's state is called, for its mark in the stepper and screen readers. */
export const STATE_WORDS: Record<GuideStepState, string> = {
  done: "Done",
  current: "Next",
  todo: "To do",
  blocked: "Waiting for Claude",
};

/** What Cue says on a step that waits for an admin to turn Claude on. */
export const BLOCKED_SAY = "Claude is not on for your account yet. Ask the person who invited you to turn it on. Meanwhile, you can do the other steps.";
