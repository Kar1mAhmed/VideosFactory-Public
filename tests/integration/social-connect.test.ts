// Connecting accounts by signing in: a sign-in that grants many accounts at once (Facebook Pages)
// must not move accounts that already sit in another project, while a single chosen account
// (YouTube channel, connect link) goes to the project it was connected for.
import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { connectAccount } from "../../src/worker/features/publishing/social.service";
import { seedProject } from "../helpers/seed";
import { str } from "../helpers/http";

let counter = 0;
const tokens = { accessToken: "access", refreshToken: "refresh", expiresInSeconds: 3600 };

async function connect(projectId: string, platformAccountId: string, moveExisting?: boolean) {
  return connectAccount(
    env,
    projectId,
    "facebook",
    { displayName: `Page ${platformAccountId}`, platformAccountId, connectedBy: "Ada", tokens },
    moveExisting === undefined ? undefined : { moveExisting },
  );
}

const newPageId = () => `fb-page-${Date.now()}-${++counter}`;

describe("reconnecting accounts from a project", () => {
  it("gives a new account the project it was connected from", async () => {
    const x = str((await seedProject()).id);
    const account = await connect(x, newPageId(), false);
    expect(account.project_id).toBe(x);
  });

  it("keeps an existing account in its own project when a many-account sign-in is made from another", async () => {
    const x = str((await seedProject()).id);
    const y = str((await seedProject()).id);
    const pageId = newPageId();
    const first = await connect(x, pageId, false);
    const again = await connect(y, pageId, false);
    expect(again.id).toBe(first.id);
    expect(again.project_id).toBe(x);
  });

  it("brings a revoked account back to the project it was connected from", async () => {
    const x = str((await seedProject()).id);
    const y = str((await seedProject()).id);
    const pageId = newPageId();
    const first = await connect(x, pageId, false);
    await env.DB.prepare("UPDATE social_accounts SET status = 'revoked' WHERE id = ?").bind(first.id).run();
    const back = await connect(y, pageId, false);
    expect(back.id).toBe(first.id);
    expect(back.project_id).toBe(y);
    expect(back.status).toBe("connected");
  });

  it("moves an existing account when one account was picked for the project (the default)", async () => {
    const x = str((await seedProject()).id);
    const y = str((await seedProject()).id);
    const pageId = newPageId();
    const first = await connect(x, pageId);
    const moved = await connect(y, pageId);
    expect(moved.id).toBe(first.id);
    expect(moved.project_id).toBe(y);
  });
});
