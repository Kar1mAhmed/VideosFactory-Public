// Types the files of the sources feature pass between them.
import type { VideoOfSourceRow } from "../media";
import type { SourceChildRow, SourceRow, VersionListRow, VersionRow } from "./sources.repo";
import type { SourceFile } from "./sources.rules";

/** One version of a package, read: its row, the version row, the files (re-pointed) and the meta block. */
export interface LoadedSource {
  source: SourceRow;
  version: VersionRow;
  files: SourceFile[];
  meta: Record<string, unknown>;
}

/** Packages made from a package, and the videos rendered from it. */
export interface SourceLinks {
  children: SourceChildRow[];
  videos: VideoOfSourceRow[];
}

/** What a package's page shows: one version, every version, and what is linked to it. */
export interface SourceDetail {
  loaded: LoadedSource;
  versions: VersionListRow[];
  links: SourceLinks;
}
