// Which saved version of a package the page shows. Only shown when there is more than one.
import { Field, Select } from "../../../ui";

export interface VersionSelectProps {
  value: number;
  options: { value: number; label: string }[];
  onChange: (version: number) => void;
}

export function VersionSelect({ value, options, onChange }: VersionSelectProps) {
  return (
    <Field label="Version" className="source-version">
      <Select
        size="sm"
        value={String(value)}
        onChange={(e) => onChange(Number(e.target.value))}
        options={options.map((o) => ({ value: String(o.value), label: o.label }))}
      />
    </Field>
  );
}
