/// <reference types="vite/client" />
// The import rules of the web code (docs/engineering/code-architecture.md, "Web"): a feature is used
// by others and by app/ only through its index.ts; ui/ and lib/ know nothing of features or the
// app; lib/ does not import ui/; features do not import app/. (A .tsx file only because the UI test
// project collects *.test.tsx.)
import { describe, expect, it } from "vitest";

const SOURCES = import.meta.glob(["./**/*.{ts,tsx}", "!./**/*.test.{ts,tsx}"], { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const TESTS = import.meta.glob("./**/*.test.{ts,tsx}", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

const IMPORT = /(?:^|\n)\s*(?:import|export)\b[^"'`;]*?from\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)|vi\.mock\(\s*["']([^"']+)["']/g;

/** "./features/a/b/c.tsx" + "../../d" -> "features/a/d" (paths relative to src/web). */
function resolve(file: string, spec: string): string {
  const parts = file.replace(/^\.\//, "").split("/").slice(0, -1);
  for (const seg of spec.split("/")) {
    if (seg === "..") parts.pop();
    else if (seg !== ".") parts.push(seg);
  }
  return parts.join("/");
}

/** Every relative import of every file: [file, what it resolves to]. */
function importsOf(files: Record<string, string>): [string, string][] {
  const out: [string, string][] = [];
  for (const [file, text] of Object.entries(files)) {
    for (const m of text.matchAll(IMPORT)) {
      const spec = m[1] ?? m[2] ?? m[3];
      if (spec?.startsWith(".")) out.push([file.replace(/^\.\//, ""), resolve(file, spec)]);
    }
  }
  return out;
}

const area = (path: string) => path.split("/")[0];
const featureOf = (path: string) => (path.startsWith("features/") ? path.split("/")[1] : null);
/** True for "features/x" and "features/x/index": the feature's public surface. */
const isIndex = (path: string) => /^features\/[^/]+(\/index)?$/.test(path);

function boundaryProblems(files: Record<string, string>): string[] {
  const problems: string[] = [];
  for (const [file, target] of importsOf(files)) {
    const from = area(file);
    const to = area(target);
    const fromFeature = featureOf(file);
    const toFeature = featureOf(target);
    if ((from === "ui" || from === "lib") && (to === "features" || to === "app"))
      problems.push(`${file} -> ${target}: ui/ and lib/ import no feature and not the app`);
    else if (from === "lib" && to === "ui") problems.push(`${file} -> ${target}: lib/ does not import ui/`);
    else if (fromFeature && to === "app") problems.push(`${file} -> ${target}: a feature does not import app/`);
    else if (toFeature && toFeature !== fromFeature && !isIndex(target)) problems.push(`${file} -> ${target}: use features/${toFeature}/index.ts`);
  }
  return problems;
}

describe("web import boundaries", () => {
  it("finds a feature reaching into another feature, and ui/ or lib/ reaching up", () => {
    expect(
      boundaryProblems({
        "./features/a/components/X.tsx": 'import { y } from "../../b/components/Y";\nimport { z } from "../../b";\nimport { w } from "../../b/index";',
        "./features/a/api.ts": 'import { App } from "../../app/App";',
        "./ui/Thing.tsx": 'import { y } from "../features/b";',
        "./lib/thing.ts": 'import { Button } from "../ui";\nconst m = import("../features/c/pages/P");',
        "./app/pages.ts": 'export const p = import("../features/c/pages/P");',
      }),
    ).toEqual([
      "features/a/components/X.tsx -> features/b/components/Y: use features/b/index.ts",
      "features/a/api.ts -> app/App: a feature does not import app/",
      "ui/Thing.tsx -> features/b: ui/ and lib/ import no feature and not the app",
      "lib/thing.ts -> ui: lib/ does not import ui/",
      "lib/thing.ts -> features/c/pages/P: ui/ and lib/ import no feature and not the app",
      "app/pages.ts -> features/c/pages/P: use features/c/index.ts",
    ]);
  });

  it("holds for the code", () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(200);
    expect(boundaryProblems(SOURCES)).toEqual([]);
  });

  it("holds for the tests, which use a feature the way other code does", () => {
    expect(boundaryProblems(TESTS)).toEqual([]);
  });
});
