// Types the files of the components feature pass between them.
import type { SourceFile } from "../sources";
import type { ComponentRow, ComponentUseRow, ComponentVersionListRow, ComponentVersionRow } from "./components.repo";

/** One version of a component, read: its row, the version row, the files and the meta block. */
export interface LoadedComponent {
  component: ComponentRow;
  version: ComponentVersionRow;
  files: SourceFile[];
  meta: Record<string, unknown>;
}

/** What a component's page shows: one version, every version, and the videos that used it. */
export interface ComponentDetail {
  loaded: LoadedComponent;
  versions: ComponentVersionListRow[];
  uses: ComponentUseRow[];
}
