// The logo, profile picture and banner files: each shown on white (pictures are not themed), with
// Download and Remove, and an upload row with the kind and a label.
import { useRef, useState } from "react";
import { BRAND_FILE_KINDS, BRAND_FILE_LABELS, BRAND_FILE_SIZES, type BrandFile, type BrandFileKind } from "../../../../../../shared/domain/branding";
import { fileSize } from "../../../../lib/format";
import { assetUrl, uploadAsset } from "../../../../lib/http";
import { useAction } from "../../../../lib/hooks";
import { Button, buttonClass, Card, FileInput, Input, Select, useConfirm } from "../../../../ui";
import { newBrandFileId } from "../../branding-data";

export interface BrandFilesProps {
  files: BrandFile[];
  onSave: (files: BrandFile[]) => Promise<void>;
}

const KIND_OPTIONS = BRAND_FILE_KINDS.map((k) => ({ value: k, label: BRAND_FILE_LABELS[k] }));

export function BrandFiles({ files, onSave }: BrandFilesProps) {
  const [kind, setKind] = useState<BrandFileKind>("logo");
  const [label, setLabel] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const ready = files.filter((f) => f.key);

  const upload = useAction(
    async (file: File) => {
      const stored = await uploadAsset(file);
      const entry: BrandFile = { id: newBrandFileId(), kind, label: label.trim() || file.name.replace(/\.[a-z0-9]+$/i, ""), ...stored, addedAt: new Date().toISOString() };
      await onSave([...files, entry]);
    },
    { success: "File added", onSuccess: () => setLabel("") },
  );

  return (
    <section className="stack" aria-labelledby="brand-files-title">
      <h2 className="h3" id="brand-files-title">
        Logo and banners
      </h2>
      {ready.length ? (
        <div className="brand-files">
          {ready.map((f) => (
            <BrandFileCard key={f.id} file={f} onRemove={() => onSave(files.filter((x) => x.id !== f.id))} />
          ))}
        </div>
      ) : (
        <p className="muted small">No files yet. Upload them here, or ask Claude to add them with add_branding_file.</p>
      )}
      <Card className="stack">
        <div className="brand-upload">
          <Select size="sm" className="brand-upload-kind" aria-label="Kind of file" value={kind} onChange={(e) => setKind(e.target.value as BrandFileKind)} options={KIND_OPTIONS} />
          <Input size="sm" aria-label="Label" placeholder="Label, e.g. YouTube banner 2560×1440" value={label} onChange={(e) => setLabel(e.target.value)} />
          <FileInput
            ref={input}
            aria-label="Image file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void upload.run(file);
            }}
          />
          <Button size="sm" pending={upload.pending} pendingLabel="Uploading…" onClick={() => input.current?.click()}>
            Upload image
          </Button>
        </div>
        <p className="small muted">
          PNG, JPG, WebP, GIF or SVG, up to 5 MB here (Claude can add up to 15 MB). Sizes: {BRAND_FILE_SIZES.map((s) => `${s.label} ${s.size}`).join(", ")}.
        </p>
      </Card>
    </section>
  );
}

function BrandFileCard({ file: f, onRemove }: { file: BrandFile; onRemove: () => Promise<void> }) {
  const confirm = useConfirm();
  const remove = useAction(onRemove, { success: "File removed" });
  const ask = async () => {
    if (await confirm("Remove file", "It stays in the project's history and can be restored from Settings, History.")) void remove.run();
  };
  return (
    <figure className="brand-file">
      <a className="brand-file-pic" href={assetUrl(f.key)} target="_blank" rel="noreferrer">
        <img className={f.kind === "avatar" ? "brand-file-avatar" : undefined} src={assetUrl(f.key)} alt={f.label} loading="lazy" />
      </a>
      <figcaption className="brand-file-caption">
        <strong className="small">{BRAND_FILE_LABELS[f.kind]}</strong>
        <span className="small muted">
          {f.label}
          {f.size ? ` · ${fileSize(f.size)}` : ""}
        </span>
      </figcaption>
      <div className="row">
        <a className={buttonClass({ variant: "ghost", size: "sm" })} href={assetUrl(f.key)} download>
          Download
        </a>
        <Button variant="danger" size="sm" pending={remove.pending} onClick={() => void ask()}>
          Remove
        </Button>
      </div>
    </figure>
  );
}
