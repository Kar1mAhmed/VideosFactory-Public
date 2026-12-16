// Small seeders that go through the API, so the stored data is what the real flows store.
import { signIn } from "./auth";
import { apiOk, obj, str, type JsonObject } from "./http";

let counter = 0;
const unique = (base: string) => `${base} ${++counter}`;

/**
 * Gives a style `count` example frames (PUT /api/styles/:id), so a project may pick it. The keys
 * only need the stored-asset shape: nothing reads the files.
 */
export async function addExampleFrames(styleId: string, count = 3): Promise<void> {
  const admin = await signIn("admin");
  const detail = await apiOk("GET", `/api/styles/${styleId}`, { cookie: admin });
  const pkg = obj(detail.package);
  const frames = Array.from({ length: count }, (_, i) => ({
    id: `example-test-${i + 1}`,
    kind: "example",
    key: `assets/${(++counter).toString(16).padStart(64, "0")}.png`,
    contentType: "image/png",
    size: 68,
    caption: `Test frame ${i + 1}`,
  }));
  const body = { package: { ...pkg, assets: [...(pkg.assets as JsonObject[]), ...frames] }, note: "Test frames" };
  await apiOk("PUT", `/api/styles/${styleId}`, { cookie: admin, body });
}

/** Adds a library style (POST /api/styles) with its example frames, and returns its id. `frames: 0` leaves it unfinished. */
export async function seedStyle(name = unique("Test style"), frames = 3): Promise<string> {
  const admin = await signIn("admin");
  const id = str((await apiOk("POST", "/api/styles", { cookie: admin, body: { name, summary: "A style made by a test" } })).id);
  if (frames) await addExampleFrames(id, frames);
  return id;
}

let libraryStyle: string | null = null;

/** Creates a project (POST /api/projects) on a library style and returns the project view. */
export async function seedProject(input: JsonObject = {}): Promise<JsonObject> {
  const admin = await signIn("admin");
  libraryStyle ??= await seedStyle("Base style");
  const body = { name: unique("Test project"), language: "en", styleId: libraryStyle, ...input };
  return obj((await apiOk("POST", "/api/projects", { cookie: admin, body })).project);
}

/** Creates a skill (POST /api/skills) and returns it. */
export async function seedSkill(input: JsonObject = {}): Promise<JsonObject> {
  const admin = await signIn("admin");
  const body = { name: unique("Test skill"), description: "When a test needs a skill", body: "# Rules\n\nKeep it short.", ...input };
  return obj((await apiOk("POST", "/api/skills", { cookie: admin, body })).skill);
}
