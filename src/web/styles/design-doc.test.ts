/// <reference types="node" />
// docs/DESIGN.md lists every token of tokens.css in its table (written by
// `node scripts/design-tokens.mjs`), so the doc cannot fall behind the code.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("docs/DESIGN.md token table", () => {
  it("lists every token of tokens.css", () => {
    const tokens = new Set([...read("src/web/styles/tokens.css").matchAll(/^\s*(--[\w-]+):/gm)].map((m) => m[1]));
    const doc = read("docs/DESIGN.md");
    const start = doc.indexOf("<!-- tokens:start -->");
    const table = doc.slice(start, doc.indexOf("<!-- tokens:end -->"));
    expect(start).toBeGreaterThan(-1);
    const missing = [...tokens].filter((t) => !table.includes(`| \`${t}\` |`));
    // Run `node scripts/design-tokens.mjs` to write the table again.
    expect(missing).toEqual([]);
  });
});
