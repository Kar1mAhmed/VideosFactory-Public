// Reading an account's usage from its app: the answers a Modal account can give, with fetch stubbed.
import { afterEach, describe, expect, it, vi } from "vitest";
import { type ModalAccount, modalUsage } from "./modal";

const account: ModalAccount = { name: "account4", url: "https://ws--vf-tts-web.us-east.modal.run", keyId: "ak-1", secret: "as-secret" };

const answer = (body: BodyInit | null, status = 200) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(body, { status })),
  );

afterEach(() => vi.unstubAllGlobals());

describe("modalUsage", () => {
  it("returns the numbers of a healthy account, sending the proxy token", async () => {
    answer(JSON.stringify({ credit_usd: 30, spent_usd: 13.06, left_usd: 16.94, month: "2026-12" }));
    expect(await modalUsage(account)).toMatchObject({ spentUsd: 13.06, leftUsd: 16.94, source: "assumed" });
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(String(url)).toBe("https://ws--vf-tts-web.us-east.modal.run/credit");
    expect((init?.headers as Record<string, string>)["Modal-Key"]).toBe("ak-1");
  });

  it("says why a read failed, without the token", async () => {
    answer("modal-http: workspace ac-1 is disabled", 404);
    expect(await modalUsage(account)).toMatchObject({ error: expect.stringContaining("disabled this workspace") });
    answer("", 401);
    expect(await modalUsage(account)).toMatchObject({ error: expect.stringContaining("refused the token") });
    answer("not found", 404);
    expect(await modalUsage(account)).toMatchObject({ error: expect.stringContaining("no /credit yet") });
    answer(JSON.stringify({ detail: "could not read the billing report: X" }), 503);
    expect(await modalUsage(account)).toMatchObject({ error: "Modal answered 503: could not read the billing report: X" });
    answer(JSON.stringify({ ok: true }));
    expect(await modalUsage(account)).toMatchObject({ error: expect.stringContaining("without usage numbers") });
  });

  it("reports an account that cannot be reached, never the secret", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new Error("timeout"))),
    );
    const r = await modalUsage(account);
    expect(JSON.stringify(r)).toContain("Could not reach");
    expect(JSON.stringify(r)).not.toContain("as-secret");
  });
});
