// A long document split at its second-level headings into sections that open and close; the
// first starts open. (Native <details>: the text is the person's own Markdown.)
import { wordsIn } from "../lib/format";
import { Markdown, type MarkdownProps } from "./Markdown";

export function MarkdownSections({ text }: MarkdownProps) {
  const parts = text.replace(/\r\n/g, "\n").split(/\n(?=## )/);
  const intro = parts[0].startsWith("## ") ? "" : (parts.shift() ?? "");
  const sections = parts.map((p) => {
    const nl = p.indexOf("\n");
    return { title: (nl < 0 ? p : p.slice(0, nl)).replace(/^##\s+/, ""), body: nl < 0 ? "" : p.slice(nl + 1) };
  });
  return (
    <div className="stack">
      {intro.trim() ? (
        <div className="md-read">
          <Markdown text={intro} />
        </div>
      ) : null}
      {sections.map((s, n) => (
        <details key={n} className="doc" open={n === 0}>
          <summary>
            <span>{s.title}</span>
            <span className="small muted">{wordsIn(s.body)}</span>
          </summary>
          <div className="doc-body">
            <Markdown text={s.body} />
          </div>
        </details>
      ))}
    </div>
  );
}
