// The Test button on the Configuration page (POST /api/keys/:id/test): one cheap call to the
// key's service, mocked here for ElevenLabs, Google Drive and Modal.
import { beforeAll, describe, expect, it } from "vitest";
import { signIn } from "../helpers/auth";
import { blockedRequests, mockFetch, type MockedRequest } from "../helpers/fetch-mock";
import { api, apiOk, obj, str } from "../helpers/http";

let admin = "";

beforeAll(async () => {
  admin = await signIn("admin");
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

async function addKey(provider: string, name: string, value: string): Promise<string> {
  return str(obj((await apiOk("POST", "/api/keys", { cookie: admin, body: { provider, name, value } })).key).id);
}

describe("testing a key", () => {
  it("is for admins only", async () => {
    const id = await addKey("elevenlabs", "Gate test", "sk_test_gate0123456789abcdef");
    const member = await signIn("member");
    const res = await api("POST", `/api/keys/${id}/test`, { cookie: member });
    expect(res.status).toBe(403);
    expect(res.json).toEqual({ error: "Only an admin can do that." });
  });

  it("refuses a key that does not exist, without calling anyone", async () => {
    const res = await api("POST", "/api/keys/key_doesnotexist00/test", { cookie: admin });
    expect(res.status).toBe(404);
    expect(res.json).toEqual({ error: 'No API key with the id "key_doesnotexist00".' });
    expect(blockedRequests()).toEqual([]);
  });

  it("ElevenLabs: lists the account's first page of voices with the key", async () => {
    const id = await addKey("elevenlabs", "Voices account", "sk_test_voices0123456789abcdef");
    const seen: MockedRequest[] = [];
    mockFetch("https://api.elevenlabs.io/v2/voices", (r) => {
      seen.push(r);
      return json({
        voices: [
          { voice_id: "v1", name: "One" },
          { voice_id: "v2", name: "Two" },
        ],
        has_more: true,
      });
    });
    expect(await apiOk("POST", `/api/keys/${id}/test`, { cookie: admin })).toEqual({ ok: true, message: "The key works. The account has 2+ voices." });
    expect(seen).toHaveLength(1);
    expect(seen[0].url).toContain("page_size=50");
  });

  it("ElevenLabs: says when the key is refused", async () => {
    const id = await addKey("elevenlabs", "Refused account", "sk_test_refused0123456789abcdef");
    mockFetch("https://api.elevenlabs.io/v2/voices", () => json({ detail: "invalid_api_key" }, 401));
    const res = await api("POST", `/api/keys/${id}/test`, { cookie: admin });
    expect(res.status).toBe(502);
    expect(res.json).toEqual({ error: "ElevenLabs refused the API key. Check the key under Settings, Configuration, and what the key is allowed to read." });
  });

  it("Google Drive: gets a fresh token and reads the account and its free space", async () => {
    const id = await addKey("gdrive", "Library drive", "client.apps.googleusercontent.com|client-secret|1//refresh-token");
    mockFetch("https://oauth2.googleapis.com/token", () => json({ access_token: "ya29.test", expires_in: 3600 }), "POST");
    mockFetch("https://www.googleapis.com/drive/v3/about", () =>
      json({ user: { emailAddress: "library@videos.test" }, storageQuota: { limit: "2000000000000", usage: "500000000000" } }),
    );
    expect(await apiOk("POST", `/api/keys/${id}/test`, { cookie: admin })).toEqual({ ok: true, message: "Connected to library@videos.test, 1.50 TB free." });
  });

  it("Google Drive: says when Google refuses the saved value", async () => {
    const id = await addKey("gdrive", "Old drive", "client.apps.googleusercontent.com|client-secret|1//expired-token");
    mockFetch("https://oauth2.googleapis.com/token", () => json({ error: "invalid_grant" }, 400), "POST");
    const res = await api("POST", `/api/keys/${id}/test`, { cookie: admin });
    expect(res.status).toBe(502);
    expect(res.json).toEqual({
      error:
        "Google Drive refused the saved key (invalid_grant). On the library PC run `uv run soundlib drive-auth`, then paste the new value on Settings, Configuration.",
    });
  });

  it("Modal: asks the voice service for its health and voices", async () => {
    const id = await addKey("modal", "Modal one", "https://ws-one--vf-tts-web.modal.run#wk-abc.ws-def");
    mockFetch("https://ws-one--vf-tts-web.modal.run/health", () => json({ voices: ["en-amy", "de-karl"] }));
    expect(await apiOk("POST", `/api/keys/${id}/test`, { cookie: admin })).toEqual({
      ok: true,
      message: "The voice service answers. Voices: en-amy, de-karl.",
    });
  });

  it("Modal: says when the token is refused", async () => {
    const id = await addKey("modal", "Modal two", "https://ws-two--vf-tts-web.modal.run#wk-abc.ws-def");
    mockFetch("https://ws-two--vf-tts-web.modal.run/health", () => json({}, 401));
    const res = await api("POST", `/api/keys/${id}/test`, { cookie: admin });
    expect(res.status).toBe(502);
    expect(res.json).toEqual({ error: "Modal refused the token. Create a new proxy token and paste the key again." });
  });
});
