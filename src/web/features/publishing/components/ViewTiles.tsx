// The count tiles that double as the view switcher: what is in the scope, per view. The active
// tile is ink; a tile with work waiting (to review, failed) has a coloured number.
import { Pressable } from "../../../ui";
import type { View } from "../hooks";

const TILES: { id: View; label: string; help: string }[] = [
  { id: "review", label: "To review", help: "Waiting for a person to approve" },
  { id: "ready", label: "Not posted yet", help: "Approved, not live in this scope" },
  { id: "scheduled", label: "Scheduled", help: "Waiting or uploading" },
  { id: "failed", label: "Failed", help: "The last attempt failed" },
  { id: "live", label: "Live", help: "Posted in this scope" },
  { id: "channels", label: "Channels", help: "Where videos can go" },
];

export interface ViewTilesProps {
  view: View;
  /** Null while the first load runs. */
  counts: Record<View, number> | null;
  onChange: (view: View) => void;
}

export function ViewTiles({ view, counts, onChange }: ViewTilesProps) {
  return (
    <div className="pub-tiles" role="group" aria-label="View">
      {TILES.map((t) => {
        const n = counts?.[t.id] ?? null;
        const hot = !!n && (t.id === "failed" || t.id === "review");
        return (
          <Pressable
            key={t.id}
            aria-pressed={view === t.id}
            className={`pub-tile t-${t.id}${view === t.id ? " active" : ""}${hot ? " hot" : ""}`}
            onClick={() => onChange(t.id)}
          >
            <span className="pub-tile-n" aria-hidden={n === null || undefined}>
              {n === null ? "–" : n}
            </span>
            <span className="pub-tile-label">{t.label}</span>
            <span className="pub-tile-help">{t.help}</span>
          </Pressable>
        );
      })}
    </div>
  );
}
