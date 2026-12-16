// Expenses: anyone signed in records what the team spends in EGP, EUR or USD, lists a month (or
// all time) with the totals per currency, and deletes their own (an admin any).
import { beforeAll, describe, expect, it } from "vitest";
import { MEMBER, signIn } from "../helpers/auth";
import { api, apiOk, arr, obj, str, type JsonObject } from "../helpers/http";

let admin = "";
let member = "";

beforeAll(async () => {
  admin = await signIn("admin");
  member = await signIn("member");
});

const add = async (cookie: string, body: JsonObject) => obj((await apiOk("POST", "/api/expenses", { cookie, body })).expense);
const list = async (cookie: string, month = "all") => apiOk("GET", `/api/expenses?month=${month}`, { cookie });

describe("expenses", () => {
  it("needs a session", async () => {
    expect((await api("GET", "/api/expenses")).status).toBe(401);
    expect((await api("POST", "/api/expenses", { body: { item: "x" } })).status).toBe(401);
  });

  it("records an expense and lists it with the totals per currency", async () => {
    const e = await add(member, { spentOn: "2026-12-03", item: "  ElevenLabs  ", amount: 22, currency: "usd", note: "Creator plan" });
    expect(e).toMatchObject({
      spentOn: "2026-12-03",
      item: "ElevenLabs",
      amount: 22,
      currency: "USD",
      note: "Creator plan",
      addedBy: { name: MEMBER.name },
      canDelete: true,
    });
    await add(admin, { spentOn: "2026-12-10", item: "Modal credits", amount: 10.555, currency: "USD" });
    await add(admin, { spentOn: "2026-12-11", item: "Mic", amount: "1500", currency: "EGP" });
    await add(admin, { spentOn: "2026-11-20", item: "Old one", amount: 5, currency: "EUR" });

    const dec = await list(member, "2026-12");
    expect(dec.month).toBe("2026-12");
    expect(arr(dec.expenses).map((x) => obj(x).item)).toEqual(["Mic", "Modal credits", "ElevenLabs"]);
    expect(dec.totals).toEqual([
      { currency: "EGP", amount: 1500, count: 1 },
      { currency: "USD", amount: 32.56, count: 2 },
    ]);
    // canDelete is the reader's: the member's own only.
    expect(arr(dec.expenses).map((x) => obj(x).canDelete)).toEqual([false, false, true]);

    const all = await list(member);
    expect(all.month).toBeNull();
    expect(arr(all.expenses)).toHaveLength(4);
  });

  it("refuses bad input", async () => {
    const bad = async (body: JsonObject) => (await api("POST", "/api/expenses", { cookie: member, body })).status;
    const ok = { spentOn: "2026-12-01", item: "Thing", amount: 1, currency: "EGP" };
    expect(await bad({ ...ok, item: " " })).toBe(400);
    expect(await bad({ ...ok, amount: 0 })).toBe(400);
    expect(await bad({ ...ok, currency: "GBP" })).toBe(400);
    expect(await bad({ ...ok, spentOn: "2026-02-31" })).toBe(400);
    expect((await api("GET", "/api/expenses?month=2026-13", { cookie: member })).status).toBe(400);
  });

  it("lets the person who added it or an admin delete", async () => {
    const mine = await add(member, { spentOn: "2026-12-05", item: "Mine", amount: 3, currency: "EUR" });
    const theirs = await add(admin, { spentOn: "2026-12-05", item: "Theirs", amount: 4, currency: "EUR" });
    expect((await api("DELETE", `/api/expenses/${str(theirs.id)}`, { cookie: member })).status).toBe(403);
    await apiOk("DELETE", `/api/expenses/${str(mine.id)}`, { cookie: member });
    await apiOk("DELETE", `/api/expenses/${str(theirs.id)}`, { cookie: admin });
    expect((await api("DELETE", `/api/expenses/${str(mine.id)}`, { cookie: admin })).status).toBe(404);
    const items = arr((await list(admin)).expenses).map((x) => obj(x).item);
    expect(items).not.toContain("Mine");
    expect(items).not.toContain("Theirs");
  });
});
