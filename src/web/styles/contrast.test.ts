/// <reference types="node" />
// The colour pairs the dashboard draws together meet WCAG AA in both themes: 4.5:1 for text, 3:1
// for the edges and marks a person must see (control borders, focus ring, status dots). The values
// are read from tokens.css, with a translucent colour laid over what is under it, so editing a
// token can never quietly break a pair. When you put two tokens together in a new way, add the pair.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const CSS = readFileSync(join(process.cwd(), "src/web/styles/tokens.css"), "utf8");

/** The custom properties of the block that sets `color-scheme: <scheme>`. */
function block(scheme: "light" | "dark"): Record<string, string> {
  const at = CSS.indexOf(`color-scheme: ${scheme}`);
  const end = CSS.indexOf("\n}", at);
  const out: Record<string, string> = {};
  for (const m of CSS.slice(at, end).matchAll(/(--[\w-]+):\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

const LIGHT = block("light");
const DARK = { ...LIGHT, ...block("dark") };

type Rgba = [number, number, number, number];

function parse(value: string): Rgba {
  const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const h = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join("") : hex[1];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
  }
  const rgb = value.match(/^rgba?\(([^)]+)\)$/);
  if (rgb) {
    const [r, g, b, a = 1] = rgb[1].split(",").map(Number);
    return [r, g, b, a];
  }
  throw new Error(`Not a colour: ${value}`);
}

const over = (top: Rgba, under: Rgba): Rgba => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1) as Rgba;
const luminance = (c: Rgba) => {
  const [r, g, b] = c.slice(0, 3).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: Rgba, b: Rgba) => {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

function contrast(tokens: Record<string, string>, fg: string, bg: string, under = "--surface-sheet"): number {
  const value = (name: string) => {
    const v = tokens[name];
    if (!v) throw new Error(`${name} is not defined in tokens.css`);
    return parse(v);
  };
  let back = value(bg);
  if (back[3] < 1) back = over(back, value(under));
  let front = value(fg);
  if (front[3] < 1) front = over(front, back);
  return ratio(front, back);
}

const SURFACES = ["--surface-sheet", "--surface-sunken", "--surface-raised", "--surface-comment", "--warn-wash", "--danger-wash"];
const TILES = ["--tile-lilac", "--tile-mint", "--tile-sun", "--tile-coral", "--tile-sky"];

/** [foreground, background, minimum, what is under a translucent background]. */
const PAIRS: [string, string, number, string?][] = [
  // Text and its kinds on every surface text sits on.
  ...SURFACES.flatMap((bg): [string, string, number][] =>
    ["--text", "--text-muted", "--text-faint", "--danger-text", "--ok-text", "--warn-text", "--info-text"].map((fg) => [fg, bg, 4.5]),
  ),
  // "Claude" as an author name, on the cards a post sits on.
  ...["--surface-sheet", "--surface-sunken", "--surface-raised"].map((bg): [string, string, number] => ["--claude", bg, 4.5]),
  ["--text", "--surface-desk", 4.5],
  ["--text-muted", "--surface-desk", 4.5],
  ["--text-muted", "--surface-hover", 4.5, "--surface-sheet"],
  // Text on fills.
  ["--text-on-inverse", "--surface-inverse", 4.5],
  ["--text-on-inverse-muted", "--surface-inverse", 4.5],
  ["--text-on-float", "--surface-float", 4.5],
  ["--text-on-float-muted", "--surface-float", 4.5],
  ["--text-on-accent", "--accent", 4.5],
  ["--text-on-accent", "--accent-hover", 4.5],
  ["--text-on-danger", "--danger", 4.5],
  ["--text-on-danger", "--danger-hover", 4.5],
  ["--text-on-highlight", "--highlight", 4.5],
  ["--text-on-highlight-muted", "--highlight", 4.5],
  ["--text-on-chart-tip", "--chart-tip", 4.5],
  ["--text-on-chart-tip-muted", "--chart-tip", 4.5],
  ["--ok-text", "--ok-soft", 4.5],
  ["--warn-text", "--warn-soft", 4.5],
  ["--danger-text", "--danger-soft", 4.5],
  ["--info-text", "--info-soft", 4.5],
  ["--text", "--diff-insert", 4.5],
  ["--danger-text", "--diff-delete", 4.5],
  ...TILES.flatMap((t): [string, string, number, string][] => [
    ["--tile-text", t, 4.5, t],
    ["--tile-text-muted", t, 4.5, t],
  ]),
  // Edges and marks a person must see (3:1).
  ...["--surface-sheet", "--surface-raised", "--surface-sunken"].flatMap((bg): [string, string, number][] => [
    ["--border-control", bg, 3],
    ["--focus", bg, 3],
    ["--border-ink", bg, 3],
  ]),
  ["--focus", "--surface-desk", 3],
  ["--surface-sheet", "--accent", 3], // the switch's knob on its on-track
  ["--ok", "--surface-sheet", 3],
  ["--warn", "--surface-sheet", 3],
  ["--danger-dot", "--surface-sheet", 3],
  ["--info", "--surface-sheet", 3],
  ["--warn-line", "--warn-soft", 3], // the scheduled ring on a platform mark
  ["--danger-line", "--surface-sheet", 3], // the danger button's edge
  ["--chart-1", "--surface-sheet", 3],
  ["--chart-1", "--surface-sunken", 3],
  ["--accent", "--surface-sheet", 3], // a checked checkbox or a range's fill
  ["--claude", "--claude-soft", 3], // the Claude mark on its tile
];

describe("token contrast", () => {
  for (const [name, tokens] of [
    ["light", LIGHT],
    ["dark", DARK],
  ] as const) {
    it(`meets 4.5:1 for text and 3:1 for marks in ${name}`, () => {
      const failing = PAIRS.map(([fg, bg, min, under]) => ({ pair: `${fg} on ${bg}`, ratio: contrast(tokens, fg, bg, under), min }))
        .filter((p) => p.ratio < p.min)
        .map((p) => `${p.pair}: ${p.ratio.toFixed(2)} (needs ${p.min})`);
      expect(failing).toEqual([]);
    });
  }

  it("has every dark surface step in order: desk < sunken < sheet < raised", () => {
    const l = (n: string) => luminance(parse(DARK[n]));
    expect(l("--surface-desk")).toBeLessThan(l("--surface-sunken"));
    expect(l("--surface-sunken")).toBeLessThan(l("--surface-sheet"));
    expect(l("--surface-sheet")).toBeLessThan(l("--surface-raised"));
  });
});
