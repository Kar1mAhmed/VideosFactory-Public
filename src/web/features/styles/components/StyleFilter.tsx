// Search and a technique filter over the style library, shown once the library is big enough to
// need them.
import type { StyleListItem } from "../../../../../shared/contracts/styles";
import { SearchInput, Select, Toolbar } from "../../../ui";
import { FILTER_FROM, filterStyles, techniqueLabel, usedTechniques } from "../style-filter";

export interface StyleFilterProps {
  styles: StyleListItem[];
  query: string;
  onQuery: (q: string) => void;
  technique: string;
  onTechnique: (t: string) => void;
}

export function StyleFilter({ styles, query, onQuery, technique, onTechnique }: StyleFilterProps) {
  if (styles.length < FILTER_FROM) return null;
  const options = [{ value: "", label: "All techniques" }, ...usedTechniques(styles).map((t) => ({ value: t, label: techniqueLabel(t) }))];
  return (
    <Toolbar
      end={
        <span className="small muted">
          {filterStyles(styles, query, technique).length} of {styles.length}
        </span>
      }
    >
      <SearchInput label="Search styles" value={query} onChange={onQuery} />
      <Select size="sm" className="styles-technique" aria-label="Technique" value={technique} onChange={(e) => onTechnique(e.target.value)} options={options} />
    </Toolbar>
  );
}
