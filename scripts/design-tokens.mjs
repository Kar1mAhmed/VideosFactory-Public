// Writes the token table of docs/DESIGN.md from src/web/styles/tokens.css: every token, its light
// and dark value and its use (the comment after it in tokens.css, or its group). The table sits
// between the <!-- tokens:start --> and <!-- tokens:end --> markers; nothing else is touched.
//   node scripts/design-tokens.mjs           rewrite the table
//   node scripts/design-tokens.mjs --check   exit 1 if the table is out of date
// src/web/styles/design-doc.test.ts fails when a token is missing from the table.
import { readFileSync, writeFileSync } from "node:fs";

const TOKENS = "src/web/styles/tokens.css";
const DOC = "docs/DESIGN.md";
const START = "<!-- tokens:start -->";
const END = "<!-- tokens:end -->";

const css = readFileSync(TOKENS, "utf8");

/** The declarations of the rule block that contains `marker`, in order, with group and use. */
function block(marker) {
  const at = css.indexOf(marker);
  if (at < 0) throw new Error(`${TOKENS}: no block with "${marker}"`);
  const end = css.indexOf("\n}", at);
  const out = [];
  let group = "";
  for (const line of css.slice(at, end).split("\n")) {
    const heading = line.match(/\/\*\s*-{2,}\s*(.+?)\s*-{2,}/);
    if (heading) group = heading[1];
    const decl = line.match(/^\s*(--[\w-]+):\s*(.+?);\s*(?:\/\*\s*(.*?)\s*\*\/)?\s*$/);
    if (decl) out.push({ name: decl[1], value: decl[2], use: decl[3] ?? "", group });
  }
  return out;
}

const light = block("color-scheme: light");
const dark = new Map(block("color-scheme: dark").map((t) => [t.name, t.value]));
const derived = block("/* Derived values").map((t) => ({ ...t, group: "derived (recomputed in each theme)" }));
const phone = new Map(block("@media (max-width: 860px)").map((t) => [t.name, t.value]));

const show = (value) => (value.startsWith("url(") ? "an SVG (data URL)" : value.replace(/\|/g, "\\|"));
const cell = (value) => `\`${show(value)}\``;

function table() {
  const rows = ["| Token | Light | Dark | Use |", "|---|---|---|---|"];
  let group = null;
  for (const t of [...light, ...derived]) {
    if (t.group !== group) {
      group = t.group;
      rows.push(`| **${group}** | | | |`);
    }
    const d = dark.get(t.name);
    const darkCell = d === undefined || d === t.value ? "same" : cell(d);
    const extra = phone.has(t.name) ? ` On phones (≤ 860 px): \`${phone.get(t.name)}\`.` : "";
    rows.push(`| \`${t.name}\` | ${cell(t.value)} | ${darkCell} | ${(t.use + extra).trim()} |`);
  }
  return rows.join("\n");
}

const doc = readFileSync(DOC, "utf8");
const from = doc.indexOf(START);
const to = doc.indexOf(END);
if (from < 0 || to < from) throw new Error(`${DOC}: add ${START} and ${END} around the token table`);
const next = `${doc.slice(0, from + START.length)}\n${table()}\n${doc.slice(to)}`;

if (process.argv.includes("--check")) {
  if (next !== doc) {
    console.error(`${DOC}: the token table is out of date. Run: node scripts/design-tokens.mjs`);
    process.exit(1);
  }
} else if (next !== doc) {
  writeFileSync(DOC, next);
  console.log(`${DOC}: token table written (${light.length + derived.length} tokens).`);
}
