// The palette: one row per colour with its swatch, name, role and where it is used. A palette keeps
// between 2 and 12 colours. The swatch colour is the style's data, so it is set inline.
import { PALETTE_ROLES, type PaletteColor } from "../../../../../../shared/domain/style";
import { Button, ColorInput, Icon, IconButton, Input, Select } from "../../../../ui";
import { PALETTE_MAX, PALETTE_MIN, newPaletteColor } from "../../style-data";

export interface PaletteEditorProps {
  palette: PaletteColor[];
  onChange: (palette: PaletteColor[]) => void;
}

const ROLE_OPTIONS = PALETTE_ROLES.map((r) => ({ value: r.value, label: r.label }));

export function PaletteEditor({ palette, onChange }: PaletteEditorProps) {
  const update = (i: number, patch: Partial<PaletteColor>) => onChange(palette.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  return (
    <div className="palette">
      {palette.map((c, i) => (
        <div key={i} className="swatch-row">
          <ColorInput aria-label={`${c.name} colour`} value={c.hex} onChange={(e) => update(i, { hex: e.target.value.toUpperCase() })} />
          <Input aria-label="Colour name" value={c.name} onChange={(e) => update(i, { name: e.target.value })} />
          <Select
            className="swatch-role"
            aria-label="Role"
            value={c.role}
            onChange={(e) => update(i, { role: e.target.value as PaletteColor["role"] })}
            options={ROLE_OPTIONS}
          />
          <Input
            className="swatch-usage"
            aria-label="Where it is used"
            placeholder="Where it is used"
            value={c.usage}
            onChange={(e) => update(i, { usage: e.target.value })}
          />
          <IconButton
            className="swatch-remove"
            label={`Remove ${c.name}`}
            disabled={palette.length <= PALETTE_MIN}
            onClick={() => onChange(palette.filter((_, j) => j !== i))}
          >
            <Icon name="close" size={16} />
          </IconButton>
        </div>
      ))}
      <Button
        variant="ghost"
        size="sm"
        className="self-start"
        disabled={palette.length >= PALETTE_MAX}
        onClick={() => onChange([...palette, newPaletteColor(palette.length + 1)])}
      >
        Add a colour
      </Button>
    </div>
  );
}
