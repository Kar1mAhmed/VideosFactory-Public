// The footage tools refuse a call without the site address before they read anything (the links
// to the job's files are built from it).
import { describe, expect, it } from "vitest";
import type { Actor, Env } from "../../platform/env";
import { AppError } from "../../platform/errors";
import { footageTools } from "./footage.mcp";

// Any read of the database fails the test: the refusal must come first.
const env = {
  get DB(): D1Database {
    throw new Error("The database was read before the site address was checked.");
  },
} as unknown as Env;
const actor: Actor = { kind: "claude", id: "tok_1", name: "Claude (test)" };

describe("generate_stills and generate_takes", () => {
  it.each(["generate_stills", "generate_takes"])("%s asks for the site address before looking the project up", async (name) => {
    const tool = footageTools.find((t) => t.name === name);
    if (!tool) throw new Error(`No tool ${name}`);
    const err = await tool.run(env, { project: "no-such-project", look: "x", shots: { a: "b" }, stills_job: "ftg_1", motion_look: "x", takes: {} }, actor).then(
      () => null,
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(AppError);
    expect(err).toMatchObject({ status: 400, message: "This needs the site address; call it through the VideosFactory MCP server." });
  });
});
