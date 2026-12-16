// Types of the styles feature shared by its service, view and tools.
import type { StyleVersionEntry } from "../../../../shared/contracts/styles";
import type { StylePackage } from "../../../../shared/domain/style";
import type { StyleRow } from "./styles.repo";

/** One version of a style, read and normalised. */
export interface LoadedStyle {
  style: StyleRow;
  version: number;
  package: StylePackage;
  note: string;
  savedAt: string;
  savedBy: string;
}

/** One version of a style with every version of it: what the style page shows (its owning project is the project's). */
export interface StyleDetail {
  loaded: LoadedStyle;
  versions: StyleVersionEntry[];
}
