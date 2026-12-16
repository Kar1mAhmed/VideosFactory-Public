// The review list's status filter (sticky above the list) and the keyboard hint.
import { Tabs, Toolbar } from "../../../ui";
import { FILTERS, STATUS_LABEL, type ScriptFilter, type StatusCounts } from "../labels";

export interface ScriptFiltersProps {
  value: ScriptFilter;
  counts: StatusCounts;
  onChange: (filter: ScriptFilter) => void;
}

export function ScriptFilters({ value, counts, onChange }: ScriptFiltersProps) {
  return (
    <Toolbar className="sc-toolbar">
      <Tabs
        label="Filter scripts"
        size="sm"
        value={value}
        onChange={onChange}
        items={FILTERS.map((f) => ({ id: f, label: f === "all" ? "All" : STATUS_LABEL[f], count: counts[f] }))}
      />
      <span className="small muted sc-keys" aria-hidden="true">
        <kbd>J</kbd> <kbd>K</kbd> next, previous · <kbd>A</kbd> approve · <kbd>R</kbd> reject · <kbd>C</kbd> comment · <kbd>E</kbd> edit
      </span>
    </Toolbar>
  );
}
