// Signing in to connect accounts: the provider names and who may finish a sign-in.
import { describe, expect, it } from "vitest";
import type { Env, User } from "../../platform/env";
import { completeGoogleSignIn, completeProviderSignIn, isOAuthProvider, providerLabel } from "./oauth.service";

// These refusals happen before the env is touched.
const env = {} as Env;

describe("signing in to connect accounts", () => {
  it("knows the providers with their own sign-in", () => {
    expect(["facebook", "instagram", "tiktok", "youtube", "google"].filter(isOAuthProvider)).toEqual(["facebook", "instagram", "tiktok"]);
    expect(providerLabel("tiktok")).toBe("TikTok");
  });

  it("lets only a signed-in admin connect an account for a project", async () => {
    const member: User = {
      id: "usr_max",
      name: "Max",
      email: "max@example.com",
      role: "member",
      kind: "team",
      claude_access: 0,
      is_active: 1,
      has_password: 1,
      created_at: "2026-01-01T00:00:00.000Z",
    };
    await expect(completeGoogleSignIn(env, { kind: "p", projectId: "prj_1", user: null }, "code", "https://x.test")).rejects.toThrow(
      "Sign in to the dashboard as an admin first.",
    );
    await expect(completeProviderSignIn(env, "tiktok", { projectId: "prj_1", user: member, code: "code", origin: "https://x.test" })).rejects.toThrow(
      "Sign in to the dashboard as an admin first.",
    );
  });
});
