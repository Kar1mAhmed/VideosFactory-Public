// The files of a package (a video source or a component), grouped by folder, with a reader on the
// right. A file that points at a library sound, image or voiceover says so instead of a copy.
import { useMemo } from "react";
import type { PackageFileView } from "../../../../../shared/contracts/sources";
import { fileSize } from "../../../lib/format";
import { buttonClass, Pressable } from "../../../ui";
import { packageFileUrl } from "../api";
import { FileText } from "./FileText";

const pointerText = (origin: string) =>
  origin.startsWith("sound:")
    ? `the library sound ${origin.slice(6)}`
    : origin.startsWith("image:")
      ? `the library image ${origin.slice(6)}`
      : origin.startsWith("voiceover:")
        ? "the registered voiceover"
        : "";

export interface FileBrowserProps {
  kind: "sources" | "components";
  id: string;
  version: number;
  files: PackageFileView[];
  /** The open file's path, or "" for none. */
  path: string;
  onPick: (path: string) => void;
}

export function FileBrowser({ kind, id, version, files, path, onPick }: FileBrowserProps) {
  // Group by folder so a 40-file package reads as five or six groups.
  const groups = useMemo(() => {
    const m = new Map<string, PackageFileView[]>();
    for (const f of files) {
      const dir = f.path.includes("/") ? f.path.slice(0, f.path.lastIndexOf("/")) : ".";
      m.set(dir, [...(m.get(dir) ?? []), f]);
    }
    return [...m.entries()];
  }, [files]);
  const file = files.find((f) => f.path === path) ?? null;
  const url = file ? packageFileUrl(kind, id, version, file.path) : "";
  const pointer = file ? pointerText(file.origin) : "";

  return (
    <div className="file-browser">
      <nav className="file-list" aria-label="Files">
        {groups.map(([dir, list]) => (
          <div key={dir}>
            <span className="file-dir">{dir}/</span>
            {list.map((f) => (
              <Pressable
                key={f.path}
                className={`file-row${f.path === path ? " active" : ""}`}
                aria-current={f.path === path || undefined}
                onClick={() => onPick(f.path)}
              >
                <span>{f.path.split("/").pop()}</span>
                <span className="muted">{fileSize(f.size)}</span>
              </Pressable>
            ))}
          </div>
        ))}
      </nav>
      <div className="file-view">
        {!file ? (
          <p className="muted">Pick a file to read it.</p>
        ) : (
          <>
            <div className="row between nowrap">
              <code className="file-path">{file.path}</code>
              <a className={buttonClass({ variant: "ghost", size: "sm" })} href={packageFileUrl(kind, id, version, file.path, true)}>
                Download
              </a>
            </div>
            {pointer ? <p className="small muted">Not stored in the package: this points at {pointer}.</p> : null}
            {file.origin === "unlinked" ? (
              <p className="muted">
                Only the name of this file is kept: it was in no library when the package was saved. The package's notes say where it comes from.
              </p>
            ) : file.text ? (
              <FileText url={url} />
            ) : /\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(file.path) ? (
              <audio className="file-audio" controls preload="none" src={url} />
            ) : /\.(png|jpe?g|webp|gif)$/i.test(file.path) ? (
              <img className="file-image" src={url} alt={file.path} />
            ) : (
              <p className="muted">This file cannot be shown here. Download it to open it.</p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
