// Older notes that point at code built for a style. Kept editable for styles that have them; new
// reusable code lives in the component library.
import { COMPONENT_KINDS, type StyleComponent } from "../../../../../../shared/domain/style";
import { Button, Card, EmptyState, Field, Input, Select, Textarea } from "../../../../ui";

export interface ComponentsSectionProps {
  components: StyleComponent[];
  onChange: (components: StyleComponent[]) => void;
}

const KIND_OPTIONS = COMPONENT_KINDS.map((k) => ({ value: k, label: k }));

export function ComponentsSection({ components, onChange }: ComponentsSectionProps) {
  const update = (i: number, patch: Partial<StyleComponent>) => onChange(components.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <div className="stack">
      {components.map((c, i) => (
        <Card key={c.id} className="stack">
          <div className="form-grid">
            <Field label="Name">
              <Input value={c.name} onChange={(e) => update(i, { name: e.target.value })} />
            </Field>
            <Field label="Kind">
              <Select value={c.kind} onChange={(e) => update(i, { kind: e.target.value as StyleComponent["kind"] })} options={KIND_OPTIONS} />
            </Field>
            <Field label="Path in the renderer repo" className="wide">
              <Input className="mono" value={c.path} onChange={(e) => update(i, { path: e.target.value })} />
            </Field>
            <Field label="What it can do" className="wide">
              <Textarea className="styles-short-text" value={c.notes} onChange={(e) => update(i, { notes: e.target.value })} />
            </Field>
          </div>
          <Button variant="danger" size="sm" className="self-start" onClick={() => onChange(components.filter((_, j) => j !== i))}>
            Remove
          </Button>
        </Card>
      ))}
      {!components.length ? <EmptyState title="No components yet">They get added as videos are built in this style.</EmptyState> : null}
      <Button
        variant="ghost"
        size="sm"
        className="self-start"
        onClick={() => onChange([...components, { id: `component-${Date.now().toString(36)}`, kind: "prop", name: "New component", path: "", notes: "" }])}
      >
        Add a component
      </Button>
    </div>
  );
}
