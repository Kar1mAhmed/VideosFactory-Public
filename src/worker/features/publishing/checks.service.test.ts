// Refusing to acknowledge an unknown platform's check, before any database read.
import { describe, expect, it } from "vitest";
import type { Actor, Env } from "../../platform/env";
import { AppError } from "../../platform/errors";
import { acknowledgeCheck } from "./checks.service";

// These refusals happen before the env is touched.
const env = {} as Env;
const actor: Actor = { kind: "user", id: "usr_ada", name: "Ada" };

async function refusal(promise: Promise<unknown>): Promise<{ status: number; message: string }> {
  try {
    await promise;
  } catch (err) {
    if (err instanceof AppError) return { status: err.status, message: err.message };
    throw err;
  }
  throw new Error("Expected a refusal.");
}

describe("acknowledgeCheck", () => {
  it("refuses an unknown platform", async () => {
    expect(await refusal(acknowledgeCheck(env, "vid_1", "myspace", actor))).toEqual({ status: 400, message: "Unknown platform." });
  });
});
