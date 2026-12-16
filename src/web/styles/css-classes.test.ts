/// <reference types="vite/client" />
/// <reference types="node" />
// Every class a stylesheet in src/web/styles defines is used by the web code: its name appears in a
// .ts/.tsx file, or it starts with a prefix the code completes at run time (`s-${state}`), or it is
// on the allowlist below with the reason. A class nothing uses is dead CSS: delete it. (A .tsx file
// only because the UI test project collects *.test.tsx. The stylesheets are read from disk: Vitest
// hands a test an empty string for a CSS import, even a ?raw one.)
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const STYLES = join(process.cwd(), "src/web/styles");
const CSS = Object.fromEntries(
  readdirSync(STYLES, { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".css"))
    .map((f) => [`./${relative(STYLES, join(STYLES, f)).replace(/\\/g, "/")}`, readFileSync(join(STYLES, f), "utf8")]),
);
const CODE = import.meta.glob(["../**/*.{ts,tsx}", "!../**/*.test.{ts,tsx}"], { query: "?raw", import: "default", eager: true }) as Record<string, string>;

/** Classes the code never writes, and why they stay. */
const ALLOWED: Record<string, string> = {
  // Rendered Markdown (ui/Markdown.tsx builds the HTML as a string of tags, not class names).
  // Nothing is allowed for that today; add a class here with its reason when one is needed.
};

/** Class names in the selectors of a stylesheet (comments and url() stripped). */
function classesOf(css: string): string[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/url\([^)]*\)/g, "");
  const out = new Set<string>();
  for (const m of text.matchAll(/([^{}]+)\{/g)) {
    const selector = m[1].trim();
    if (selector.startsWith("@")) continue;
    for (const c of selector.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) out.add(c[1]);
  }
  return [...out];
}

/** Prefixes the code completes at run time: `s-${...}` in a template, "s-" + x. */
function dynamicPrefixes(code: string): string[] {
  const out = new Set<string>();
  for (const m of code.matchAll(/([a-z][a-z0-9-]*-)\$\{/g)) out.add(m[1].split(/\s/).pop() ?? m[1]);
  for (const m of code.matchAll(/["'`]([a-z][a-z0-9-]*-)["'`]\s*\+/g)) out.add(m[1]);
  return [...out];
}

function unusedClasses(css: Record<string, string>, code: Record<string, string>, allowed: Record<string, string>): string[] {
  const all = Object.values(code).join("\n");
  const words = new Set(all.match(/[A-Za-z0-9_-]+/g) ?? []);
  const prefixes = dynamicPrefixes(all);
  const unused: string[] = [];
  for (const [file, text] of Object.entries(css)) {
    for (const name of classesOf(text)) {
      // A completed class is the prefix and one more word: `s-${state}` stands for s-posted, not s-posted-row.
      if (words.has(name) || name in allowed || prefixes.some((p) => name.startsWith(p) && !name.slice(p.length).includes("-"))) continue;
      unused.push(`${file.replace(/^\.\//, "styles/")}: .${name}`);
    }
  }
  return [...new Set(unused)].sort();
}

describe("stylesheet classes", () => {
  it("finds a class nothing writes, and accepts written, completed and allowed ones", () => {
    const css = { "./ui/X.css": ".x-used, .x-gone { } .s-posted .y-dyn { } .md-only { }" };
    const code = { "../ui/X.tsx": 'const a = "x-used"; const b = `s-${state}`; const c = "y-" + "dyn";' };
    expect(unusedClasses(css, code, { "md-only": "rendered Markdown" })).toEqual(["styles/ui/X.css: .x-gone"]);
  });

  it("holds for the dashboard's stylesheets", () => {
    expect(Object.keys(CSS).length).toBeGreaterThan(30);
    expect(Object.keys(CODE).length).toBeGreaterThan(200);
    expect(unusedClasses(CSS, CODE, ALLOWED)).toEqual([]);
  });
});
