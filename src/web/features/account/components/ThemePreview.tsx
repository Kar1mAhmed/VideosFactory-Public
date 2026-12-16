// A small drawing of the dashboard in one theme: desk, sidebar, sheet, tiles and the main button.
// It sets data-theme on itself, so it shows that theme's real tokens whatever theme is on.
// "system" shows light and dark side by side.
import type { ThemePreference } from "../../../lib/theme";

function Scene() {
  return (
    <span className="tp-desk">
      <span className="tp-side">
        <i />
        <i />
        <i />
      </span>
      <span className="tp-sheet">
        <b />
        <i />
        <span className="tp-tiles">
          <span className="tp-tile-lilac" />
          <span className="tp-tile-mint" />
          <span className="tp-tile-sun" />
        </span>
        <span className="tp-button" />
      </span>
    </span>
  );
}

export interface ThemePreviewProps {
  theme: ThemePreference;
}

export function ThemePreview({ theme }: ThemePreviewProps) {
  if (theme === "system")
    return (
      <span className="theme-preview split" aria-hidden="true">
        <span className="theme-preview-half" data-theme="light">
          <Scene />
        </span>
        <span className="theme-preview-half" data-theme="dark">
          <Scene />
        </span>
      </span>
    );
  return (
    <span className="theme-preview" data-theme={theme} aria-hidden="true">
      <Scene />
    </span>
  );
}
