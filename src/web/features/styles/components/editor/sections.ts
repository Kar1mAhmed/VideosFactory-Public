// The style editor's sections: the fixed ones around the token groups of shared/domain/style.ts, how the
// side menu groups them, and the line under each heading. A token group that is not listed in a
// menu group still shows, under "More".
import { STYLE_GROUPS } from "../../../../../../shared/domain/style";

export interface EditorSection {
  id: string;
  title: string;
}

export const EDITOR_SECTIONS: EditorSection[] = [
  { id: "overview", title: "Overview" },
  { id: "palette", title: "Palette" },
  ...STYLE_GROUPS.filter((g) => g.id !== "identity").map((g) => ({ id: g.id, title: g.title })),
  { id: "guides", title: "Guides" },
  { id: "examples", title: "Examples" },
  { id: "components", title: "Components" },
  { id: "history", title: "History" },
];

const MENU_GROUPS = [
  { title: "Look", ids: ["overview", "palette", "typography", "rendering", "captions"] },
  { title: "Behaviour", ids: ["motion", "characters", "sound", "format"] },
  { title: "Material", ids: ["guides", "examples", "components"] },
  { title: "Versions", ids: ["history"] },
];

/** The menu's groups with their sections, "More" last for anything unlisted. */
export const EDITOR_MENU: { title: string; sections: EditorSection[] }[] = [
  ...MENU_GROUPS,
  { title: "More", ids: EDITOR_SECTIONS.map((s) => s.id).filter((id) => !MENU_GROUPS.some((g) => g.ids.includes(id))) },
]
  .map((g) => ({ title: g.title, sections: EDITOR_SECTIONS.filter((s) => g.ids.includes(s.id)) }))
  .filter((g) => g.sections.length);

export const SECTION_INTRO: Record<string, string> = {
  overview: "What this style is for, in words Claude can match a topic against.",
  palette: "Roles tell Claude what each colour is for. A video may use only these colours.",
  guides:
    "The written half of the style. Claude reads every guide before it plans a video, so write what a newcomer needs to draw the next frame the same way as the last.",
  examples:
    "Frames that show the style done right. Claude looks at these before designing a shot; the caption should say what the frame shows and which rule it demonstrates.",
  components:
    "Older notes that point at code built for this style. Reusable code is now kept in the component library, where Claude finds, fetches and saves it; nothing new needs adding here.",
  history: "Every save is kept. Restoring an old version saves it again as the newest one, so nothing is lost.",
};

export const isEditorSection = (id: string) => EDITOR_SECTIONS.some((s) => s.id === id);
