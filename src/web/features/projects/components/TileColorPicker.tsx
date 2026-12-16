// The project's tile colour: five swatches as a radio group (arrows move and choose).
import { PROJECT_COLORS, type ProjectColor } from "../../../../../shared/contracts/projects";
import { RadioGroup } from "../../../ui";

export interface TileColorPickerProps {
  value: string;
  onChange: (color: ProjectColor) => void;
}

const NAMES: Record<ProjectColor, string> = { lilac: "Lilac", mint: "Mint", sun: "Sun", coral: "Coral", sky: "Sky" };

export function TileColorPicker({ value, onChange }: TileColorPickerProps) {
  return (
    <RadioGroup
      label="Tile colour"
      className="projects-colors"
      optionClassName="color-pick"
      value={value as ProjectColor}
      onChange={onChange}
      options={PROJECT_COLORS.map((c) => ({ value: c, label: NAMES[c], title: NAMES[c], className: `bg-${c}`, children: null }))}
    />
  );
}
