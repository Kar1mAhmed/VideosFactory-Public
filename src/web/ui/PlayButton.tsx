// A round play button for audio listed in a row (a sound, a voiceover, a voice sample): DESIGN.md
// "anything with audio plays where it is listed". One thing plays at a time in the whole dashboard:
// starting a sound stops the last one, and any <audio> or <video> that starts playing stops it too.
// Each button follows only its own state, so a click re-renders two buttons, never the whole list.
import { useSyncExternalStore } from "react";
import { Spinner } from "./Spinner";

type PlayState = "idle" | "loading" | "playing";

let audio: HTMLAudioElement | null = null;
let current: { src: string; state: Exclude<PlayState, "idle"> } | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

function set(next: typeof current) {
  current = next;
  notify();
}

/** Stops whatever a PlayButton is playing. */
export function stopPlayback() {
  audio?.pause();
  if (current) set(null);
}

function player(): HTMLAudioElement {
  if (audio) return audio;
  const a = new Audio();
  a.preload = "none";
  a.addEventListener("playing", () => current && current.state !== "playing" && set({ ...current, state: "playing" }));
  a.addEventListener("ended", () => set(null));
  a.addEventListener("error", () => current && set(null));
  // Another player on the page (a video, an <audio controls>) started: this one gives way.
  document.addEventListener("play", (e) => e.target !== a && current && stopPlayback(), true);
  audio = a;
  return a;
}

function toggle(src: string) {
  if (current?.src === src) {
    stopPlayback();
    return;
  }
  const a = player();
  a.src = src;
  set({ src, state: "loading" });
  Promise.resolve(a.play()).then(
    () => current?.src === src && current.state !== "playing" && set({ src, state: "playing" }),
    () => current?.src === src && set(null),
  );
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** What the button for this file shows now. */
function usePlayState(src: string): PlayState {
  return useSyncExternalStore(
    subscribe,
    () => (current?.src === src ? current.state : "idle"),
    () => "idle",
  );
}

export interface PlayButtonProps {
  /** The audio file's URL. */
  src: string;
  /** What plays, for the accessible name: "Play <label>" / "Stop <label>". */
  label: string;
  className?: string;
}

export function PlayButton({ src, label, className }: PlayButtonProps) {
  const state = usePlayState(src);
  const on = state !== "idle";
  return (
    <button
      type="button"
      className={["play-btn", on && "on", className].filter(Boolean).join(" ")}
      aria-label={on ? `Stop ${label}` : `Play ${label}`}
      aria-busy={state === "loading" || undefined}
      title={on ? "Stop" : "Play"}
      onClick={(e) => {
        e.stopPropagation();
        toggle(src);
      }}
    >
      {state === "loading" ? (
        <Spinner size="sm" label={null} />
      ) : (
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
          {on ? <path d="M6 5h4v14H6zM14 5h4v14h-4z" /> : <path d="M7 4.5v15l13-7.5z" />}
        </svg>
      )}
    </button>
  );
}
