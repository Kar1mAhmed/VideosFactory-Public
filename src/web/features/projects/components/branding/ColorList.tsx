// The channel's brand colours: swatch, hex and what each is for (up to 12). The swatch shows the
// brand's own colour, which is data, not dashboard design.
import type { Branding } from "../../../../../../shared/domain/branding";
import { Button, ColorInput, Icon, IconButton, Input } from "../../../../ui";
import { MAX_BRAND_COLORS, NEW_BRAND_COLOR } from "../../branding-data";

export interface ColorListProps {
  value: Branding["colors"];
  onChange: (colors: Branding["colors"]) => void;
}


export function ColorList({ value, onChange }: ColorListProps) {
  const update = (i: number, patch: Partial<Branding["colors"][number]>) => onChange(value.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <fieldset className="field wide projects-fieldset">
      <legend className="label">Colours</legend>
      <div className="projects-rows">
        {value.map((c, i) => (
          <div key={i} className="projects-brand-color">
            <ColorInput aria-label="Colour" value={c.hex} onChange={(e) => update(i, { hex: e.target.value })} />
            <Input className="projects-hex" aria-label="Hex" value={c.hex} onChange={(e) => update(i, { hex: e.target.value.trim().toLowerCase() })} />
            <Input aria-label="Name or role" placeholder="Name or role, e.g. background" value={c.name} onChange={(e) => update(i, { name: e.target.value })} />
            <IconButton size="sm" label="Remove colour" onClick={() => onChange(value.filter((_, j) => j !== i))}>
              <Icon name="close" size={14} />
            </IconButton>
          </div>
        ))}
      </div>
      {value.length < MAX_BRAND_COLORS ? (
        <Button variant="ghost" size="sm" className="self-start" onClick={() => onChange([...value, { name: "", hex: NEW_BRAND_COLOR }])}>
          Add colour
        </Button>
      ) : null}
    </fieldset>
  );
}
