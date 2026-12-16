// The channel's fonts and what each is used for (up to 6).
import type { Branding } from "../../../../../../shared/domain/branding";
import { Button, Icon, IconButton, Input } from "../../../../ui";
import { MAX_BRAND_FONTS } from "../../branding-data";

export interface FontListProps {
  value: Branding["fonts"];
  onChange: (fonts: Branding["fonts"]) => void;
}

export function FontList({ value, onChange }: FontListProps) {
  const update = (i: number, patch: Partial<Branding["fonts"][number]>) => onChange(value.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <fieldset className="field wide projects-fieldset">
      <legend className="label">Fonts</legend>
      <div className="projects-rows">
        {value.map((f, i) => (
          <div key={i} className="projects-brand-font">
            <Input aria-label="Font" placeholder="Font, e.g. Rakkas" value={f.name} onChange={(e) => update(i, { name: e.target.value })} />
            <Input aria-label="Used for" placeholder="Used for, e.g. the logo wordmark" value={f.use} onChange={(e) => update(i, { use: e.target.value })} />
            <IconButton size="sm" label="Remove font" onClick={() => onChange(value.filter((_, j) => j !== i))}>
              <Icon name="close" size={14} />
            </IconButton>
          </div>
        ))}
      </div>
      {value.length < MAX_BRAND_FONTS ? (
        <Button variant="ghost" size="sm" className="self-start" onClick={() => onChange([...value, { name: "", use: "" }])}>
          Add font
        </Button>
      ) : null}
    </fieldset>
  );
}
