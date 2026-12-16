// The style editor: a section menu, the section's form, and the example frames with the save box. Three
// layouts by the width of the page column (styles.css): side by side, menu above, one column.
// Ctrl+S or ⌘S saves. The open section is in the URL (?section=). Read-only (a team style a creator
// opens) shows every section with its fields switched off and no save box.
import { useState } from "react";
import type { StyleDetailView } from "../../../../../shared/contracts/styles";
import { STYLE_GROUPS, setPath, type StyleTokens } from "../../../../../shared/domain/style";
import { useHotkey, useUrlState } from "../../../lib/hooks";
import { NewerVersionNotice, QueryState } from "../../../ui";
import { useStyleDraft } from "../hooks";
import { FONT_SUGGESTIONS } from "../style-data";
import { ComponentsSection } from "./editor/ComponentsSection";
import { EditorNav } from "./editor/EditorNav";
import { EditorSkeleton } from "./editor/EditorSkeleton";
import { ExamplesSection } from "./editor/ExamplesSection";
import { GuidesSection } from "./editor/GuidesSection";
import { HistorySection } from "./editor/HistorySection";
import { OverviewSection } from "./editor/OverviewSection";
import { PaletteEditor } from "./editor/PaletteEditor";
import { FramesPanel } from "./editor/FramesPanel";
import { SaveBox } from "./editor/SaveBox";
import { EDITOR_SECTIONS, SECTION_INTRO, isEditorSection } from "./editor/sections";
import { TokenFields } from "./editor/TokenFields";

export interface StyleEditorProps {
  styleId: string;
  /** After a save or a restore (the project page refreshes its style line). */
  onSaved?: (saved: StyleDetailView) => void;
  /** Shown but not editable: a team style, shared with a creator to read and start projects from. */
  readOnly?: boolean;
}

export function StyleEditor({ styleId, onSaved, readOnly = false }: StyleEditorProps) {
  const { query, data, base, draft, dirty, newer, latestVersion, discard, note, setNote, edit, save, restore } = useStyleDraft(styleId, onSaved);
  const [sectionParam, setSection] = useUrlState("section", "overview");
  const section = isEditorSection(sectionParam) ? sectionParam : "overview";
  const [frame, setFrame] = useState(0);

  useHotkey(
    "mod+s",
    () => {
      if (dirty && !readOnly) void save.run();
    },
    { inFields: true },
  );

  if (!data || !draft)
    return (
      <QueryState query={query} skeleton={<EditorSkeleton />}>
        {() => <EditorSkeleton />}
      </QueryState>
    );

  const { pkg } = draft;
  const setToken = (path: string, value: unknown) => {
    edit({ pkg: { ...pkg, tokens: setPath<StyleTokens>(pkg.tokens, path, value) } });
  };
  const group = STYLE_GROUPS.find((g) => g.id === section && g.id !== "identity");
  const frames = pkg.assets.filter((a) => a.kind === "example");

  return (
    <div className="editor">
      <datalist id="font-suggestions">
        {FONT_SUGGESTIONS.map((f) => (
          <option key={f} value={f} />
        ))}
      </datalist>
      <EditorNav current={section} onPick={setSection} />

      {/* A disabled fieldset switches off every field and button inside it. */}
      <fieldset className="editor-main editor-fields" disabled={readOnly}>
        {newer ? (
          <NewerVersionNotice
            message={`Version ${latestVersion} was saved meanwhile. Your edits are kept, but saving them is refused until you load it.`}
            onLoad={discard}
          />
        ) : null}
        <div className="section-head">
          <h2 className="h2">{EDITOR_SECTIONS.find((s) => s.id === section)?.title}</h2>
          <p className="muted prose">{SECTION_INTRO[section] ?? group?.description}</p>
        </div>
        {section === "overview" ? <OverviewSection name={draft.name} summary={draft.summary} onChange={edit} tokens={pkg.tokens} onToken={setToken} /> : null}
        {section === "palette" ? <PaletteEditor palette={pkg.tokens.palette} onChange={(p) => setToken("palette", p)} /> : null}
        {group ? (
          <div className="form">
            <TokenFields fields={group.fields} tokens={pkg.tokens} onToken={setToken} />
          </div>
        ) : null}
        {section === "guides" ? <GuidesSection docs={pkg.docs} onChange={(docs) => edit({ pkg: { ...pkg, docs } })} /> : null}
        {section === "examples" ? <ExamplesSection assets={pkg.assets} onChange={(assets) => edit({ pkg: { ...pkg, assets } })} /> : null}
        {section === "components" ? <ComponentsSection components={pkg.components} onChange={(components) => edit({ pkg: { ...pkg, components } })} /> : null}
        {section === "history" ? (
          <HistorySection
            versions={data.versions}
            current={data.style.currentVersion}
            dirty={dirty}
            restoring={restore.pending}
            onRestore={(v) => void restore.run(v)}
          />
        ) : null}
      </fieldset>

      <aside className="editor-side" aria-label="Example frames and save">
        <FramesPanel frames={frames} frame={frame} onFrame={setFrame} onAddFrames={() => setSection("examples")} />
        {readOnly ? (
          <div className="save-box">
            <p className="small">
              <strong>A team style</strong>
            </p>
            <p className="help">Shared with you to read and to start projects from. A project gets its own copy, which you can change.</p>
          </div>
        ) : (
          <SaveBox version={base} dirty={dirty} note={note} onNote={setNote} saving={save.pending} onSave={() => void save.run()} />
        )}
      </aside>
    </div>
  );
}
