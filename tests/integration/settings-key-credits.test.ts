// Credit tracking of ElevenLabs keys and Modal accounts: Refresh and Refresh all (ElevenLabs mocked), flags a person
// or a Claude session reports and clears, and the MCP tools: check_key_credits, report_key_problem
// and the credit note under get_api_key that names another key when the project's is short.
import { beforeAll, describe, expect, it } from "vitest";
import { signIn } from "../helpers/auth";
import { mockFetch } from "../helpers/fetch-mock";
import { api, apiOk, arr, obj, str, type JsonObject } from "../helpers/http";
import { mcpOk } from "../helpers/mcp";
import { seedProject } from "../helpers/seed";

let admin = "";
let member = "";

beforeAll(async () => {
  admin = await signIn("admin");
  member = await signIn("member");
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const RESET = Math.floor(Date.parse("2027-01-02T00:00:00Z") / 1000);

type Answer = { used: number; quota: number; tier?: string } | number;

/**
 * Mocks ElevenLabs' subscription call for this test. The mock cannot see which key asks, so it
 * gives the answers in order (the last one repeats); call `answer(...)` again to start a new list.
 */
function subscriptions(): (...answers: Answer[]) => void {
  let list: Answer[] = [];
  let i = 0;
  mockFetch("https://api.elevenlabs.io/v1/user/subscription", () => {
    const a = list[Math.min(i++, list.length - 1)];
    if (typeof a === "number") return json({ detail: { status: "invalid_api_key" } }, a);
    return json({
      tier: a.tier ?? "starter",
      status: "active",
      character_count: a.used,
      character_limit: a.quota,
      next_character_count_reset_unix: RESET,
      next_invoice: a.tier === "free" ? null : { next_payment_attempt_unix: RESET + 3600 },
    });
  });
  return (...answers) => {
    list = answers;
    i = 0;
  };
}

async function addKey(name: string, value: string): Promise<string> {
  return str(obj((await apiOk("POST", "/api/keys", { cookie: admin, body: { provider: "elevenlabs", name, value } })).key).id);
}

const keyOf = async (id: string): Promise<JsonObject> => obj(arr((await apiOk("GET", "/api/keys", { cookie: member })).keys).find((k) => obj(k).id === id));

describe("key credits", () => {
  it("starts unchecked, and Refresh reads the plan, credits, reset and renewal from ElevenLabs", async () => {
    const id = await addKey("Credits one", "sk_test_credits_one_0123456789");
    expect(obj((await keyOf(id)).credit)).toMatchObject({ level: "unknown", summary: "Not checked yet", left: null });

    subscriptions()({ used: 39_886, quota: 40_000 });
    const refreshed = obj(obj((await apiOk("POST", `/api/keys/${id}/refresh`, { cookie: member })).key).credit);
    expect(refreshed).toMatchObject({
      level: "out",
      plan: "starter",
      used: 39_886,
      quota: 40_000,
      left: 114,
      resetsAt: "2027-01-02T00:00:00.000Z",
      renewsAt: "2027-01-02T01:00:00.000Z",
      summary: "114 of 40,000 credits left",
    });
    expect(obj((await keyOf(id)).credit)).toMatchObject({ level: "out", left: 114 });
  });

  it("records a refused key as a failed check, without failing the request", async () => {
    const id = await addKey("Credits refused", "sk_test_credits_refused_0123");
    subscriptions()(401);
    const credit = obj(obj((await apiOk("POST", `/api/keys/${id}/refresh`, { cookie: member })).key).credit);
    expect(credit).toMatchObject({ level: "error", error: "ElevenLabs refused the key.", summary: "Check failed: ElevenLabs refused the key" });
  });

  it("does not check credits of services that report none", async () => {
    const id = str(
      obj(
        (
          await apiOk("POST", "/api/keys", {
            cookie: admin,
            body: { provider: "gdrive", name: "No credits", value: "client-id|client-secret|refresh-token" },
          })
        ).key,
      ).id,
    );
    expect((await keyOf(id)).credit).toBeNull();
    const res = await api("POST", `/api/keys/${id}/refresh`, { cookie: member });
    expect(res.status).toBe(400);
  });

  it("reads a Modal account's usage from its app: dollars used and left, flagged when low, out or unreadable", async () => {
    const add = async (name: string, ws: string) =>
      str(
        obj(
          (
            await apiOk("POST", "/api/keys", {
              cookie: admin,
              body: { provider: "modal", name, value: `https://${ws}--vf-tts-web.us-east.modal.run#wk-a.ws-b` },
            })
          ).key,
        ).id,
      );
    const okId = await add("Modal fine", "fine");
    const lowId = await add("Modal low", "low");
    const outId = await add("Modal out", "out");
    const brokenId = await add("Modal broken", "broken");
    const report = (spent: number) => () => json({ credit_usd: 30, spent_usd: spent, left_usd: 30 - spent, month: "2026-12", credit_source: "assumed" });
    mockFetch("https://fine--vf-tts-web.us-east.modal.run/credit", report(13.06), "GET");
    mockFetch("https://low--vf-tts-web.us-east.modal.run/credit", report(26), "GET");
    mockFetch("https://out--vf-tts-web.us-east.modal.run/credit", report(30.34), "GET");
    mockFetch("https://broken--vf-tts-web.us-east.modal.run/credit", () => new Response("modal-http: workspace ac-1 is disabled", { status: 404 }), "GET");
    subscriptions()({ used: 1000, quota: 10_000, tier: "free" });

    const r = await apiOk("POST", "/api/keys/refresh", { cookie: member });
    expect(r.failed).toBe(1);

    const fine = obj((await keyOf(okId)).credit);
    expect(fine).toMatchObject({
      level: "ok",
      unit: "usd",
      assumed: true,
      used: 13.06,
      quota: 30,
      left: 16.94,
      resetsAt: expect.stringMatching(/^\d{4}-\d{2}-01T00:00:00/),
    });
    expect(fine.checkedAt).toEqual(expect.any(String));
    expect(obj((await keyOf(lowId)).credit)).toMatchObject({ level: "low", left: 4 });
    expect(obj((await keyOf(outId)).credit)).toMatchObject({ level: "out", used: 30.34, left: 0 });
    expect(obj((await keyOf(brokenId)).credit)).toMatchObject({ level: "error", error: expect.stringContaining("disabled this workspace") });
    // Modal accounts are refreshed one at a time too, and a person cannot flag one (the flags are ElevenLabs problems).
    const singleId = await add("Modal single", "single");
    mockFetch("https://single--vf-tts-web.us-east.modal.run/credit", report(1), "GET");
    expect(obj(obj((await apiOk("POST", `/api/keys/${singleId}/refresh`, { cookie: member })).key).credit)).toMatchObject({ level: "ok", left: 29 });
    expect((await api("POST", `/api/keys/${lowId}/flag`, { cookie: member, body: { problem: "blocked" } })).status).toBe(400);
    // The other tests count ElevenLabs keys only: take these accounts away again.
    for (const id of [okId, lowId, outId, brokenId, singleId]) await apiOk("DELETE", `/api/keys/${id}`, { cookie: admin });
  });

  it("Refresh all checks every ElevenLabs key", async () => {
    subscriptions()({ used: 1000, quota: 10_000, tier: "free" });
    const r = await apiOk("POST", "/api/keys/refresh", { cookie: member });
    expect(Number(r.checked)).toBeGreaterThanOrEqual(2);
    expect(r.failed).toBe(0);
  });

  it("a person flags a key, and clears the flag", async () => {
    const id = await addKey("Credits flagged", "sk_test_credits_flagged_0123");
    subscriptions()({ used: 100, quota: 10_000, tier: "free" });
    const flagged = obj(
      obj((await apiOk("POST", `/api/keys/${id}/flag`, { cookie: member, body: { problem: "blocked", note: "detected_unusual_activity" } })).key).credit,
    );
    expect(flagged.level).toBe("flagged");
    expect(obj(flagged.flag)).toMatchObject({ problem: "blocked", note: "detected_unusual_activity" });
    // A check with plenty left does not clear a block: only a person can.
    await apiOk("POST", `/api/keys/${id}/refresh`, { cookie: member });
    expect(obj((await keyOf(id)).credit).level).toBe("flagged");
    const cleared = obj(obj((await apiOk("DELETE", `/api/keys/${id}/flag`, { cookie: member })).key).credit);
    expect(cleared).toMatchObject({ level: "ok", flag: null });
  });

  it("out of credits clears by itself when the credits come back", async () => {
    const id = await addKey("Credits reset", "sk_test_credits_reset_01234");
    subscriptions()({ used: 9_900, quota: 10_000, tier: "free" }, { used: 0, quota: 10_000, tier: "free" });
    await apiOk("POST", `/api/keys/${id}/flag`, { cookie: member, body: { problem: "out_of_credits" } });
    expect(obj((await keyOf(id)).credit).level).toBe("flagged");
    await apiOk("POST", `/api/keys/${id}/refresh`, { cookie: member });
    expect(obj((await keyOf(id)).credit)).toMatchObject({ level: "ok", flag: null, left: 10_000 });
  });
});

describe("key credits over MCP", () => {
  it("get_api_key names another key when the project's cannot cover the job; report_key_problem flags it", async () => {
    const answer = subscriptions();
    const empty = await addKey("MCP empty", "sk_test_mcp_empty_0123456789");
    const full = await addKey("MCP full", "sk_test_mcp_full_01234567890");
    const project = await seedProject({ name: "Credit project" });
    await apiOk("PATCH", `/api/projects/${str(project.id)}`, { cookie: admin, body: { settings: { voiceKeyId: empty } } });
    answer({ used: 0, quota: 500_000 });
    await apiOk("POST", `/api/keys/${full}/refresh`, { cookie: member });

    // get_api_key checks the project's key live: 100 left.
    answer({ used: 39_900, quota: 40_000 });
    const text = await mcpOk("get_api_key", { project: str(project.id), chars: 1500 });
    expect(text).toContain("ElevenLabs key **MCP empty** (chosen for this project for Credit project)");
    expect(text).toContain("Credit: 100 of 40,000 credits left");
    expect(text).toContain("**This key cannot cover about 1,500 credits.** Use **MCP full** instead (500,000 of 500,000 credits left");
    expect(text).toContain('call `get_api_key` again with `key: "MCP full"`');

    const reported = await mcpOk("report_key_problem", { key: "MCP empty", problem: "out_of_credits", note: "quota_exceeded", project: str(project.id) });
    expect(reported).toContain("Flagged **MCP empty**");
    expect(reported).toContain("**Out of credits** (reported by");
    expect(obj((await keyOf(empty)).credit).level).toBe("flagged");
    expect(await mcpOk("list_api_keys")).toContain("**Out of credits**");

    answer({ used: 10, quota: 10_000, tier: "free" });
    const listed = await mcpOk("check_key_credits");
    expect(listed).toContain("## ElevenLabs keys");
    expect(listed).toContain("- **MCP full**");
    expect(listed).toContain("9,990 of 10,000 credits left · free plan · resets 2 Jan");
  });

  it("get_api_key tells the session to stop when no key can cover the job", async () => {
    const answer = subscriptions();
    const project = await seedProject({ name: "Nothing left project" });
    const lonely = await addKey("Lonely key", "sk_test_lonely_key_012345678");
    await apiOk("PATCH", `/api/projects/${str(project.id)}`, { cookie: admin, body: { settings: { voiceKeyId: lonely } } });
    answer({ used: 0, quota: 1_000 });
    await apiOk("POST", "/api/keys/refresh", { cookie: member });
    const text = await mcpOk("get_api_key", { project: str(project.id), chars: 5_000 });
    expect(text).toContain("and no other key can.** Stop before generating");
  });
});
