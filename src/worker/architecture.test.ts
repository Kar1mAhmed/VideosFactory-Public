// What ESLint cannot check about the Worker's layout (docs/engineering/code-architecture.md):
// every file in a feature folder is <topic>.<layer>.ts, a test sits next to the file it tests,
// no two features depend on each other at the service level and below, every route answers
// JSON with a type from shared/contracts, repos take ids and the time as arguments, a table is
// written by one feature only, and every MCP tool is defined in a *.mcp.ts file.
import { describe, expect, it } from "vitest";

// The sources as text, read by Vite at test time (no Node APIs: the tests type-check against the
// Workers types). Keys are paths like ./features/media/media.repo.ts.
declare global {
  interface ImportMeta {
    glob(pattern: string, options: { query: "?raw"; import: "default"; eager: true }): Record<string, string>;
  }
}
const SOURCES = import.meta.glob("./features/*/*.ts", { query: "?raw", import: "default", eager: true });
const REGISTRY = Object.values(import.meta.glob("./mcp/registry.ts", { query: "?raw", import: "default", eager: true }))[0] ?? "";

const LAYERS = ["repo", "service", "rules", "files", "markdown", "view", "routes", "middleware", "mcp", "types"];
const FILE_NAME = new RegExp(`^[a-z][a-z0-9-]*\\.(${LAYERS.join("|")})(\\.test)?\\.ts$`);
// The edge: it may call any feature, so its imports do not count toward the dependency graph.
const EDGE = /\.(routes|middleware|mcp)\.ts$|\.test\.ts$|^index\.ts$/;

const parts = Object.keys(SOURCES).map((key) => key.split("/").slice(2)) as [string, string][];
const features = [...new Set(parts.map(([feature]) => feature))].sort();
const filesOf = (feature: string) => parts.filter(([f]) => f === feature).map(([, file]) => file);
const textOf = (feature: string, file: string) => SOURCES[`./features/${feature}/${file}`] ?? "";
const importsOf = (text: string) => [...text.matchAll(/^\s*(?:import|export)\b[^;]*?\bfrom\s+"([^"]+)"/gm)].map((m) => m[1]);

/** The feature a relative import from a feature file points into, or null when it leaves features/. */
function featureOf(spec: string): string | null {
  const m = /^\.\.\/([a-z][a-z0-9-]*)(\/|$)/.exec(spec);
  return m ? m[1] : null;
}

describe("feature folders", () => {
  it("name every file <topic>.<layer>.ts (or index.ts)", () => {
    expect(features.length).toBeGreaterThan(10); // the glob found the feature folders
    const wrong = features.flatMap((f) =>
      filesOf(f)
        .filter((file) => file !== "index.ts" && !FILE_NAME.test(file))
        .map((file) => `${f}/${file}`),
    );
    expect(wrong).toEqual([]);
  });

  it("have an index.ts each", () => {
    expect(features.filter((f) => !filesOf(f).includes("index.ts"))).toEqual([]);
  });

  it("put each test next to the file it tests", () => {
    const orphans = features.flatMap((f) => {
      const files = new Set(filesOf(f));
      return filesOf(f)
        .filter((file) => file.endsWith(".test.ts") && !files.has(file.replace(/\.test\.ts$/, ".ts")))
        .map((file) => `${f}/${file}`);
    });
    expect(orphans).toEqual([]);
  });
});

/** feature -> the features its files below the edge import. */
function featureGraph(): Map<string, Set<string>> {
  const graph = new Map<string, Set<string>>();
  for (const feature of features) {
    const uses = new Set<string>();
    for (const file of filesOf(feature).filter((f) => !EDGE.test(f))) {
      for (const spec of importsOf(textOf(feature, file))) {
        const target = featureOf(spec);
        if (target && target !== feature && features.includes(target)) uses.add(target);
      }
    }
    graph.set(feature, uses);
  }
  return graph;
}

/** One cycle of the graph, as the features on it, or null when there is none. */
function findCycle(graph: Map<string, Set<string>>): string[] | null {
  const state = new Map<string, "open" | "done">();
  const path: string[] = [];
  const visit = (node: string): string[] | null => {
    if (state.get(node) === "done") return null;
    if (state.get(node) === "open") return [...path.slice(path.indexOf(node)), node];
    state.set(node, "open");
    path.push(node);
    for (const next of graph.get(node) ?? []) {
      const cycle = visit(next);
      if (cycle) return cycle;
    }
    path.pop();
    state.set(node, "done");
    return null;
  };
  for (const node of graph.keys()) {
    const cycle = visit(node);
    if (cycle) return cycle;
  }
  return null;
}

describe("dependencies between features", () => {
  it("have no cycle at the service level and below", () => {
    const graph = featureGraph();
    expect(graph.get("publishing")?.has("media")).toBe(true); // the imports were read
    expect(findCycle(graph)).toBeNull();
  });

  it("finds a cycle when there is one (the check itself works)", () => {
    const graph = new Map([
      ["a", new Set(["b"])],
      ["b", new Set(["c"])],
      ["c", new Set(["a"])],
    ]);
    expect(findCycle(graph)).toEqual(["a", "b", "c", "a"]);
  });
});

/** Every `c.json(...)` call in a text, as the source between its parentheses, with its line. */
function jsonCalls(text: string): { line: number; call: string }[] {
  const calls: { line: number; call: string }[] = [];
  for (let i = text.indexOf("c.json("); i !== -1; i = text.indexOf("c.json(", i + 1)) {
    let depth = 0;
    let j = i + "c.json".length;
    for (; j < text.length; j++) {
      if (text[j] === "(") depth++;
      else if (text[j] === ")" && --depth === 0) break;
    }
    calls.push({ line: text.slice(0, i).split("\n").length, call: text.slice(i, j + 1) });
  }
  return calls;
}

// Routes that answer JSON without a contract type, with the reason. Redirects, file and stream
// responses are not c.json and need no entry.
const UNTYPED_JSON: string[] = [];

describe("routes", () => {
  const routeFiles = features.flatMap((f) =>
    filesOf(f)
      .filter((file) => file.endsWith(".routes.ts"))
      .map((file) => ({ name: `${f}/${file}`, text: textOf(f, file) })),
  );

  it("answer every c.json with `satisfies` a type from shared/contracts", () => {
    expect(routeFiles.length).toBeGreaterThan(15); // the routes were read
    const offenders: string[] = [];
    let checked = 0;
    for (const { name, text } of routeFiles) {
      const contractTypes = new Set(
        [...text.matchAll(/^import (?:type )?\{([^}]+)\} from "(?:\.\.\/)+shared\/contracts\/[a-z-]+";/gm)].flatMap((m) =>
          m[1]
            .split(",")
            .map((s) => s.trim().replace(/^type\s+/, ""))
            .filter(Boolean),
        ),
      );
      for (const { line, call } of jsonCalls(text)) {
        const where = `${name}:${line}`;
        checked++;
        if (UNTYPED_JSON.includes(where)) continue;
        const types = [...call.matchAll(/\bsatisfies\s+([A-Za-z]+)/g)].map((m) => m[1]);
        if (!types.length || types.some((t) => !contractTypes.has(t))) offenders.push(`${where}: ${call.replace(/\s+/g, " ").slice(0, 100)}`);
      }
    }
    expect(checked).toBeGreaterThan(100); // the calls were found
    expect(offenders).toEqual([]);
  });
});

describe("repos", () => {
  it("take ids and the time as arguments (no newId( or now( in a *.repo.ts)", () => {
    const offenders = features.flatMap((f) =>
      filesOf(f)
        .filter((file) => file.endsWith(".repo.ts"))
        .filter((file) => /\b(newId|now)\(/.test(textOf(f, file)))
        .map((file) => `${f}/${file}`),
    );
    expect(offenders).toEqual([]);
  });

  it("write each table from one feature only (a table has one owner)", () => {
    const writers = new Map<string, Set<string>>();
    for (const f of features) {
      for (const file of filesOf(f).filter((name) => name.endsWith(".repo.ts"))) {
        for (const m of textOf(f, file).matchAll(/\b(?:INSERT(?: OR [A-Z]+)? INTO|(?<!DO )UPDATE|DELETE FROM)\s+([a-z_]+)/g)) {
          writers.set(m[1], (writers.get(m[1]) ?? new Set()).add(f));
        }
      }
    }
    expect(writers.get("users")).toEqual(new Set(["auth"])); // the writes were read
    const shared = [...writers].filter(([, owners]) => owners.size > 1).map(([table, owners]) => `${table}: ${[...owners].sort().join(", ")}`);
    expect(shared).toEqual([]);
  });
});

describe("MCP tools", () => {
  it("are all defined in a feature's *.mcp.ts, as mcp/registry.ts imports them", () => {
    const sources = importsOf(REGISTRY).filter((spec) => spec.startsWith("../features/"));
    expect(sources.length).toBeGreaterThan(0);
    expect(sources.filter((spec) => !/^\.\.\/features\/[a-z-]+\/[a-z-]+\.mcp$/.test(spec))).toEqual([]);
    // Nothing else feeds the list: every name in `tools` comes from one of those imports.
    const text = REGISTRY;
    const imported = new Set([...text.matchAll(/^import \{([^}]+)\} from "\.\.\/features\//gm)].flatMap((m) => m[1].split(",").map((s) => s.trim())));
    const listed = [...(text.split("export const tools")[1] ?? "").matchAll(/^\s+(?:\.\.\.)?([A-Za-z]+),?$/gm)].map((m) => m[1]);
    expect(listed.length).toBeGreaterThan(0);
    expect(listed.filter((name) => !imported.has(name))).toEqual([]);
  });
});
