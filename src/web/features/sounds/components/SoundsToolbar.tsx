// Search, group and order above the sound list. The server does the searching and sorting.
import { SOUND_LIST_SORTS, type SoundKind } from "../../../../../shared/contracts/sounds";
import { SearchInput, Select, Toolbar } from "../../../ui";
import type { SoundFilters } from "../hooks";
import { KIND_WORDS, sortWords } from "../labels";

export interface SoundsToolbarProps {
  kind: SoundKind;
  filters: SoundFilters;
  /** Groups of this kind with how many sounds each holds. */
  groups: [string, number][];
  onQuery: (q: string) => void;
  onCategory: (c: string) => void;
  onSort: (s: string) => void;
}

export function SoundsToolbar({ kind, filters, groups, onQuery, onCategory, onSort }: SoundsToolbarProps) {
  const w = KIND_WORDS[kind];
  return (
    <Toolbar
      end={
        <Select
          size="sm"
          className="sounds-select"
          aria-label="Sort"
          value={filters.sort}
          onChange={(e) => onSort(e.target.value)}
          options={SOUND_LIST_SORTS.map((s) => ({ value: s, label: sortWords(s, kind) }))}
        />
      }
    >
      <SearchInput label={`Search ${w.many}`} placeholder="Search by name, description or tag" value={filters.q} onChange={onQuery} />
      <Select size="sm" className="sounds-select" aria-label={w.group} value={filters.category} onChange={(e) => onCategory(e.target.value)}>
        <option value="">{w.groupAll}</option>
        {filters.category && !groups.some(([g]) => g === filters.category) ? <option value={filters.category}>{filters.category}</option> : null}
        {groups.map(([g, n]) => (
          <option key={g} value={g}>
            {g} ({n})
          </option>
        ))}
      </Select>
    </Toolbar>
  );
}
