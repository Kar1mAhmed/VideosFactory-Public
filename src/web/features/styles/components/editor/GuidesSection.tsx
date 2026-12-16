// The style's written guides: the four core guides (with a hint each) and any extra ones, each
// folded under its title with a word count, opened for reading with Edit one click away.
import { CORE_DOCS, type StyleDoc } from "../../../../../../shared/domain/style";
import { wordsIn } from "../../../../lib/format";
import { Button, Disclosure, Field, Input, MarkdownField } from "../../../../ui";

export interface GuidesSectionProps {
  docs: StyleDoc[];
  onChange: (docs: StyleDoc[]) => void;
}

export function GuidesSection({ docs, onChange }: GuidesSectionProps) {
  const update = (id: string, patch: Partial<StyleDoc>) => onChange(docs.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  return (
    <div className="stack">
      {docs.map((d, i) => {
        const core = CORE_DOCS.find((c) => c.id === d.id);
        return (
          <Disclosure
            key={d.id}
            defaultOpen={i === 0}
            summary={
              <>
                <strong>{d.title}</strong>
                <span className="small muted">{wordsIn(d.body)}</span>
              </>
            }
          >
            {core ? (
              <p className="help">{core.hint}</p>
            ) : (
              <Field label="Title">
                <Input value={d.title} onChange={(e) => update(d.id, { title: e.target.value })} />
              </Field>
            )}
            <MarkdownField
              label={`${d.title} guide`}
              value={d.body}
              onChange={(body) => update(d.id, { body })}
              empty="This guide is empty. Switch to Edit to write it."
            />
            {!core ? (
              <Button variant="danger" size="sm" className="self-start" onClick={() => onChange(docs.filter((x) => x.id !== d.id))}>
                Remove this guide
              </Button>
            ) : null}
          </Disclosure>
        );
      })}
      <Button
        variant="ghost"
        size="sm"
        className="self-start"
        onClick={() => onChange([...docs, { id: `guide-${Date.now().toString(36)}`, title: "New guide", body: "" }])}
      >
        Add a guide
      </Button>
    </div>
  );
}
