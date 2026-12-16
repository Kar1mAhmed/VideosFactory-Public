// Refusals of adding a social account and saving its tokens, before any database read.
import { describe, expect, it } from "vitest";
import type { Actor, Env } from "../../platform/env";
import { AppError } from "../../platform/errors";
import { addSocialAccount, saveSocialTokens } from "./social.service";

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

describe("social accounts", () => {
  it("asks for the project of an account added by hand", async () => {
    expect(await refusal(addSocialAccount(env, { projectId: "", platform: "youtube" }, actor))).toEqual({ status: 400, message: "Provide a projectId." });
  });

  it("asks for the access token when storing tokens", async () => {
    expect(await refusal(saveSocialTokens(env, "soc_1", {}, actor))).toEqual({ status: 400, message: "Provide accessToken." });
    expect(await refusal(saveSocialTokens(env, "soc_1", { accessToken: "" }, actor))).toEqual({ status: 400, message: "Provide accessToken." });
  });
});
