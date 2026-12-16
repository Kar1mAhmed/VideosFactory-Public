// The editor's side picture: the style's saved example frames, one at a time. There is no drawn
// sketch: a style is shown only by real frames, and one without enough of them says how many it
// still needs (a project cannot pick it until then). The frame is capped by the window height
// (styles.css) so Save stays visible.
import { MIN_EXAMPLE_FRAMES, type StyleAsset } from "../../../../../../shared/domain/style";
import { assetUrl } from "../../../../lib/http";
import { Button, Icon, IconButton } from "../../../../ui";

export interface FramesPanelProps {
  frames: StyleAsset[];
  frame: number;
  onFrame: (index: number) => void;
  /** Opens the Examples section, where frames are uploaded. */
  onAddFrames: () => void;
}

export function FramesPanel({ frames, frame, onFrame, onAddFrames }: FramesPanelProps) {
  const index = Math.min(frame, Math.max(0, frames.length - 1));
  const current = frames[index];
  const step = (by: number) => onFrame((index + frames.length + by) % frames.length);
  const missing = MIN_EXAMPLE_FRAMES - frames.length;
  return (
    <div className="preview-col">
      <div className="preview-frame">
        {current ? (
          <img className="frame-img" src={assetUrl(current.key)} alt={current.caption || "Example frame"} />
        ) : (
          <span className="style-thumb-empty small muted">No frames yet</span>
        )}
      </div>
      {frames.length > 1 ? (
        <div className="preview-steps">
          <IconButton size="sm" variant="plain" label="Previous frame" onClick={() => step(-1)}>
            <Icon name="back" size={16} />
          </IconButton>
          <span className="small muted">
            {index + 1} of {frames.length}
          </span>
          <IconButton size="sm" variant="plain" label="Next frame" onClick={() => step(1)}>
            <Icon name="chevronRight" size={16} />
          </IconButton>
        </div>
      ) : null}
      {missing > 0 ? (
        <>
          <p className="help style-card-warn">
            Needs {missing} more example frame{missing === 1 ? "" : "s"} before a project can pick it.
          </p>
          <Button variant="ghost" size="sm" onClick={onAddFrames}>
            Add frames
          </Button>
        </>
      ) : null}
    </div>
  );
}
