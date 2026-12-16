// The style's example frames (and other pictures): upload, set the kind, caption what each one
// shows, remove. Uploads go to storage at once; the package change is saved with the style.
import { useRef } from "react";
import { ASSET_KINDS, MIN_EXAMPLE_FRAMES, type StyleAsset } from "../../../../../../shared/domain/style";
import { assetUrl, uploadAsset } from "../../../../lib/http";
import { useAction } from "../../../../lib/hooks";
import { Button, EmptyState, FileInput, Select, Textarea, useToast } from "../../../../ui";

export interface ExamplesSectionProps {
  assets: StyleAsset[];
  onChange: (assets: StyleAsset[]) => void;
}

const KIND_OPTIONS = ASSET_KINDS.map((k) => ({ value: k.value, label: k.label }));

export function ExamplesSection({ assets, onChange }: ExamplesSectionProps) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const update = (id: string, patch: Partial<StyleAsset>) => onChange(assets.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  const upload = useAction(async (files: File[]) => {
    const added: StyleAsset[] = [];
    for (const file of files) {
      try {
        const r = await uploadAsset(file);
        added.push({
          id: `example-${Date.now().toString(36)}-${added.length}`,
          kind: "example",
          key: r.key,
          contentType: r.contentType,
          size: r.size,
          caption: "",
        });
      } catch (err) {
        toast(`${file.name}: ${err instanceof Error ? err.message : "upload failed"}`, { tone: "danger" });
      }
    }
    if (added.length) onChange([...assets, ...added]);
    if (fileRef.current) fileRef.current.value = "";
  });

  return (
    <div className="stack">
      <div className="row">
        <FileInput
          ref={fileRef}
          accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
          multiple
          aria-label="Example images"
          onChange={(e) => e.target.files?.length && void upload.run(Array.from(e.target.files))}
        />
        <Button variant="ghost" size="sm" pending={upload.pending} pendingLabel="Uploading…" onClick={() => fileRef.current?.click()}>
          Upload images
        </Button>
        <span className="small muted">PNG, JPG, WebP, GIF or SVG, up to 5 MB each.</span>
      </div>
      {assets.length ? (
        <div className="asset-grid">
          {assets.map((a) => (
            <div key={a.id} className="asset">
              <img src={assetUrl(a.key)} alt={a.caption || "Style example"} loading="lazy" />
              <Select aria-label="Kind" value={a.kind} onChange={(e) => update(a.id, { kind: e.target.value as StyleAsset["kind"] })} options={KIND_OPTIONS} />
              <Textarea
                className="asset-caption"
                aria-label="Caption"
                placeholder="What this shows and which rule it demonstrates"
                value={a.caption}
                onChange={(e) => update(a.id, { caption: e.target.value })}
              />
              <Button variant="danger" size="sm" onClick={() => onChange(assets.filter((x) => x.id !== a.id))}>
                Remove
              </Button>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState title="No example frames yet">
          Upload at least {MIN_EXAMPLE_FRAMES} frames from a video or a Remotion sample that got this style right. Until then no project can pick the style.
        </EmptyState>
      )}
    </div>
  );
}
