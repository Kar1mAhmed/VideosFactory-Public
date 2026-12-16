// Refusals of queueing and listing publications, before any database read.
import { describe, expect, it } from "vitest";
import type { Actor, Env } from "../../platform/env";
import { AppError } from "../../platform/errors";
import { listPublicationsOfVideo, queuePublications } from "./publications.service";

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

describe("queuePublications", () => {
  it("asks for the video and the platforms", async () => {
    expect(await refusal(queuePublications(env, "", [{ platform: "youtube", accountId: "soc_1" }], actor))).toEqual({
      status: 400,
      message: "Provide videoId.",
    });
    expect(await refusal(queuePublications(env, "vid_1", undefined, actor))).toEqual({ status: 400, message: "Provide platforms array." });
    expect(await refusal(queuePublications(env, "vid_1", [], actor))).toEqual({ status: 400, message: "Provide platforms array." });
  });
});

describe("listPublicationsOfVideo", () => {
  it("asks for the video", async () => {
    expect(await refusal(listPublicationsOfVideo(env, undefined))).toEqual({ status: 400, message: "Provide ?video=<id>." });
    expect(await refusal(listPublicationsOfVideo(env, ""))).toEqual({ status: 400, message: "Provide ?video=<id>." });
  });
});
