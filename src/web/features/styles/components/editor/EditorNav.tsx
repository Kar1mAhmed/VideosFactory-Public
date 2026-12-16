// The style editor's grouped section menu. Wide: a sticky column with group headings. Narrower
// (container queries in styles.css): one scrolling row of pills.
import { Pressable } from "../../../../ui";
import { EDITOR_MENU } from "./sections";

export interface EditorNavProps {
  current: string;
  onPick: (id: string) => void;
}

export function EditorNav({ current, onPick }: EditorNavProps) {
  return (
    <nav className="editor-nav" aria-label="Style sections">
      {EDITOR_MENU.map((g) => (
        <div key={g.title} className="editor-nav-group">
          <span className="editor-nav-title">{g.title}</span>
          {g.sections.map((s) => (
            <Pressable
              key={s.id}
              aria-current={current === s.id ? "page" : undefined}
              className={`side-tab${current === s.id ? " active" : ""}`}
              onClick={() => onPick(s.id)}
            >
              {s.title}
            </Pressable>
          ))}
        </div>
      ))}
    </nav>
  );
}
