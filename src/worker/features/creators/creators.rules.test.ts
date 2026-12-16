import { describe, expect, it } from "vitest";
import { CREATOR_ROUTES, CREATOR_TOOLS, isCreatorTool, matchCreatorRoute } from "./creators.rules";

describe("creator routes", () => {
  it("matches a listed route and reads its params", () => {
    expect(matchCreatorRoute("GET", "/videos/vid_1/file")).toMatchObject({ route: { path: "/videos/:id/file" }, params: { id: "vid_1" } });
    expect(matchCreatorRoute("HEAD", "/videos/vid_1/file")?.route.path).toBe("/videos/:id/file");
    expect(matchCreatorRoute("POST", "/social-accounts/x/connect")).toBeNull();
  });

  it("refuses the team's pages and admin actions", () => {
    for (const [method, path] of [
      ["GET", "/users"],
      ["POST", "/users"],
      ["POST", "/creators"],
      ["GET", "/keys"],
      ["GET", "/ideas"],
      ["GET", "/analytics"],
      ["GET", "/activity"],
      ["PUT", "/claude/instructions"],
      ["PATCH", "/claude/tokens/tok_1"],
      ["GET", "/connect-links"],
      ["POST", "/sounds"],
      ["PATCH", "/images/img_1"],
      ["PUT", "/skills/x"],
      ["GET", "/projects/prj_1/scripts"],
    ])
      expect(matchCreatorRoute(method, path), `${method} ${path}`).toBeNull();
  });

  it("checks every route that names one thing by id", () => {
    for (const r of CREATOR_ROUTES) {
      const named = r.path
        .split("/")
        .filter((p) => p.startsWith(":"))
        .map((p) => p.slice(1));
      // Library files, assets, voices and the platform in a check are not anyone's own.
      const free =
        r.path.startsWith("/sounds") ||
        r.path.startsWith("/images") ||
        r.path.startsWith("/components") ||
        r.path.startsWith("/skills") ||
        r.path.startsWith("/voices") ||
        r.path === "/assets/:file";
      for (const p of named) if (!free && p !== "platform" && p !== "provider") expect(r.params?.[p], `${r.method} ${r.path} :${p}`).toBeDefined();
    }
  });
});

describe("creator tools", () => {
  it("leaves out the team's keys, people, ideas and scripts", () => {
    for (const t of [
      "get_api_key",
      "list_api_keys",
      "list_team",
      "list_ideas",
      "add_scripts",
      "save_skill",
      "add_sound",
      "add_image",
      "generate_stills",
      "read_community",
    ])
      expect(isCreatorTool(t), t).toBe(false);
    expect(isCreatorTool("toString")).toBe(false);
  });

  it("checks the project of every listing tool", () => {
    for (const t of ["list_videos", "list_voiceovers", "list_video_sources", "list_publications"]) expect(CREATOR_TOOLS[t].requireOneOf, t).toBeDefined();
  });
});
