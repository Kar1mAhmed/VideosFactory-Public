// A new project: the basics, a style from the library, then Create. Or have Claude ask about the
// channel and create it. The action bar at the bottom says what is still missing.
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import type { StyleListItem } from "../../../../../shared/contracts/styles";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Button, Field, Input, PageHead, Select, Textarea, useToast } from "../../../ui";
import { StylePicker } from "../../styles";
import { createProject, PROJECTS_KEY } from "../api";
import { SetupWithClaude } from "../components/SetupWithClaude";
import { LANGUAGES } from "../labels";

export function NewProjectPage() {
  const nav = useNavigate();
  const [f, setF] = useState({ name: "", description: "", language: "en" });
  const [style, setStyle] = useState<StyleListItem | null>(null);
  const ready = !!f.name.trim() && !!style;
  const create = useAction(() => createProject({ ...f, styleId: style?.id ?? "" }), {
    success: (p) => `${p.name} created`,
    onSuccess: (p) => {
      void invalidate(PROJECTS_KEY);
      nav(`/projects/${p.id}`);
    },
  });
  const toast = useToast();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!f.name.trim()) toast("Give the project a name.", { tone: "danger" });
    else if (!style) toast("Pick a style for the project.", { tone: "danger" });
    else if (ready) void create.run();
  };

  return (
    <div className="page">
      <PageHead title="New project" back={{ to: "/projects", label: "Back to projects" }} lead="Fill in the basics here, or have Claude ask you about the channel and create it for you.">
        <SetupWithClaude />
      </PageHead>
      <form className="form" onSubmit={submit}>
        <div className="form-grid">
          <Field label="Name">
            <Input required autoFocus placeholder="e.g. Curious Science" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </Field>
          <Field label="Video language">
            <Select value={f.language} onChange={(e) => setF({ ...f, language: e.target.value })} options={LANGUAGES} />
          </Field>
          <Field label="What the channel is about" className="wide">
            <Textarea className="projects-short-text" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
          </Field>
        </div>
        <section className="stack" aria-labelledby="new-project-style">
          <div>
            <h2 className="h2" id="new-project-style">
              Pick a style
            </h2>
            <p className="muted projects-lead">The project gets its own copy. You can change every part of it afterwards.</p>
          </div>
          <StylePicker label="Style" value={style?.id} onPick={setStyle} />
        </section>
        <div className="action-bar">
          <span className="small">
            {!f.name.trim() ? (
              "Give the project a name."
            ) : !style ? (
              "Pick a style to continue."
            ) : (
              <>
                Style: <strong>{style.name}</strong>
              </>
            )}
          </span>
          {/* Not disabled: a disabled default button would make Enter do nothing at all. */}
          <Button type="submit" pending={create.pending} pendingLabel="Creating…">
            Create project
          </Button>
        </div>
      </form>
    </div>
  );
}
