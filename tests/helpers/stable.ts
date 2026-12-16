// Replaces the parts of a response that change on every run (ids, times, tokens, signed
// links, content hashes) with placeholders, so shapes and wording can be snapshotted.

const RULES: [RegExp, string][] = [
  [/vf_[A-Za-z0-9_-]{30,}/g, "<token>"],
  // The first characters of a token, kept to tell tokens apart (api_tokens.prefix).
  [/\bvf_[A-Za-z0-9_-]{6}(?![A-Za-z0-9_-])/g, "vf_<prefix>"],
  [/\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z?\b/g, "<time>"],
  [/\b\d{4}-\d{2}-\d{2} \d{2}:\d{2}\b/g, "<time>"],
  [/\b\d{4}-\d{2}-\d{2}\b/g, "<date>"],
  [/([?&])exp=\d+/g, "$1exp=<exp>"],
  [/([?&])sig=[A-Za-z0-9_%-]+/g, "$1sig=<sig>"],
  [/\b[a-f0-9]{64}\b/g, "<sha256>"],
  [/\b([a-z]{1,5})_[a-z0-9]{14}\b/g, "<$1-id>"],
  [/-archived-[a-z0-9]{6}\b/g, "-archived-<x>"],
  [/\/invite\/[A-Za-z0-9_-]{20,}/g, "/invite/<invite>"],
  [/\/connect\/[A-Za-z0-9_-]{20,}/g, "/connect/<link>"],
];

export function stableText(text: string): string {
  return RULES.reduce((out, [pattern, replacement]) => out.replace(pattern, replacement), text);
}

/** Deep copy with every string passed through `stableText`. */
export function stable<T>(value: T): T {
  if (typeof value === "string") return stableText(value) as T;
  if (Array.isArray(value)) return value.map((v) => stable(v)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, stable(v)])) as T;
  }
  return value;
}

/** The type of each field ("string", "number", "null", nested shapes), for pinning a response's shape. */
export function shapeOf(value: unknown): unknown {
  if (value === null) return "null";
  if (Array.isArray(value)) return value.length ? [shapeOf(value[0])] : [];
  if (typeof value === "object") return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, shapeOf(v)]));
  return typeof value;
}
