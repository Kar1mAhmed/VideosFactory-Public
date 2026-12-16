// A token group's form, generated from its field list in shared/domain/style.ts, so a new token field
// needs no change here.
import { getPath, type Field as FieldDef, type StyleTokens } from "../../../../../../shared/domain/style";
import { Checkbox, Field, Input, Select, Switch, TagsInput, Textarea } from "../../../../ui";

interface FieldInputProps {
  field: FieldDef;
  value: unknown;
  onChange: (v: unknown) => void;
}

function FieldInput({ field, value, onChange }: FieldInputProps) {
  switch (field.type) {
    case "text":
      return <Input value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
    case "textarea":
      return <Textarea value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
    case "font-family":
      return <Input list="font-suggestions" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
    case "toggle":
      // A bare switch: the Field's label names it; On or Off beside it is only the visible state.
      return (
        <span className="row">
          <Switch checked={Boolean(value)} onChange={onChange} />
          <span aria-hidden="true">{value ? "On" : "Off"}</span>
        </span>
      );
    case "tags":
      return <TagsInput value={Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []} onChange={onChange} />;
    case "select": {
      const known = value == null || value === "" || field.options.some((o) => o.value === String(value));
      return (
        <Select value={String(value ?? "")} onChange={(e) => onChange(typeof value === "number" ? Number(e.target.value) : e.target.value)}>
          {!known ? <option value={String(value)}>{String(value)}</option> : null}
          {field.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      );
    }
    case "number":
      // An optional number: a checkbox with its own label ("Automatic") switches the slider off.
      if (field.optional && value == null)
        return (
          <span className="range-row">
            <Checkbox label={field.optional} checked onChange={() => onChange(Math.round((field.min + field.max) / 2))} />
          </span>
        );
      return (
        <span className="range-row">
          {field.optional ? <Checkbox label={field.optional} checked={false} onChange={() => onChange(null)} /> : null}
          <Input
            type="range"
            min={field.min}
            max={field.max}
            step={field.step}
            value={Number(value ?? field.min)}
            onChange={(e) => onChange(Number(e.target.value))}
          />
          <output>
            {Number(value ?? 0)}
            {field.unit ? ` ${field.unit}` : ""}
          </output>
        </span>
      );
  }
}

export interface TokenFieldsProps {
  fields: FieldDef[];
  tokens: StyleTokens;
  onToken: (path: string, value: unknown) => void;
}

export function TokenFields({ fields, tokens, onToken }: TokenFieldsProps) {
  return (
    <div className="form-grid">
      {fields.map((f) => (
        <Field key={f.path} label={f.label} help={f.help} className={f.type === "textarea" || f.type === "tags" ? "wide" : undefined}>
          <FieldInput field={f} value={getPath(tokens, f.path)} onChange={(v) => onToken(f.path, v)} />
        </Field>
      ))}
    </div>
  );
}
