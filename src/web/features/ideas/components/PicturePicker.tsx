// Screenshots for a new idea: pick up to MAX_IDEA_IMAGES files, see them, click one to make it the cover.
import { useEffect, useMemo } from "react";
import { MAX_IDEA_IMAGES } from "../../../../../shared/contracts/ideas";
import { Chip, Field, Input, Pressable } from "../../../ui";

export const PICTURE_TYPES = "image/jpeg,image/png,image/webp";

export interface PicturePickerProps {
  files: File[];
  cover: number;
  onFiles: (files: File[]) => void;
  onCover: (index: number) => void;
}

export function PicturePicker({ files, cover, onFiles, onCover }: PicturePickerProps) {
  const previews = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files]);
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);
  return (
    <>
      <Field label="Screenshots" help={`Up to ${MAX_IDEA_IMAGES} pictures, JPG, PNG or WebP. Click one to make it the cover.`} className="wide">
        <Input type="file" multiple accept={PICTURE_TYPES} onChange={(e) => onFiles([...(e.target.files ?? [])].slice(0, MAX_IDEA_IMAGES))} />
      </Field>
      {previews.length ? (
        <div className="idea-thumbs wide">
          {previews.map((src, k) => (
            <Pressable
              key={src}
              className={`idea-thumb${k === cover ? " active" : ""}`}
              onClick={() => onCover(k)}
              aria-pressed={k === cover}
              aria-label={`Make picture ${k + 1} the cover`}
            >
              <img src={src} alt="" />
              {k === cover ? (
                <Chip tone="ink" size="xs">
                  Cover
                </Chip>
              ) : null}
            </Pressable>
          ))}
        </div>
      ) : null}
    </>
  );
}
