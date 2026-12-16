// Searching the style library by name, summary, tagline and drawing technique.
import type { StyleListItem } from "../../../../shared/contracts/styles";
import { TECHNIQUES } from "../../../../shared/domain/style";
import { matchesQuery } from "../../lib/format";

export const techniqueLabel = (value: string) => TECHNIQUES.find((t) => t.value === value)?.label ?? value.replace(/-/g, " ");

/** The library shows search and the technique filter only from this many styles. */
export const FILTER_FROM = 7;

export function filterStyles(styles: StyleListItem[], query: string, technique: string): StyleListItem[] {
  return styles.filter(
    (s) =>
      (!technique || s.tokens.rendering.technique === technique) &&
      matchesQuery(`${s.name} ${s.summary} ${s.tokens.identity.tagline} ${techniqueLabel(s.tokens.rendering.technique)}`, query),
  );
}

/** The techniques used in the library, sorted, for the filter. */
export const usedTechniques = (styles: StyleListItem[]) => [...new Set(styles.map((s) => s.tokens.rendering.technique))].sort();
