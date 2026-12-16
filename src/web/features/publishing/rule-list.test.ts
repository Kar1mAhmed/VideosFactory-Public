import { describe, expect, it } from "vitest";
import type { PlatformRuleView } from "../../../../shared/contracts/publishing";
import { draftOf, openProposals, proposalChanges, ruleEdit, rulesInForce } from "./rule-list";

const row = (patch: Partial<PlatformRuleView>): PlatformRuleView => ({
  uid: "rule-YT-T4",
  id: "YT-T4",
  platform: "youtube",
  kind: "technical",
  level: "fail",
  title: "Short length",
  params: { maxSeconds: 180 },
  message: "Too long",
  sourceUrl: "https://support.google.com/youtube/answer/15424877",
  sourceQuote: "",
  reason: "",
  retire: false,
  status: "active",
  verifiedAt: "2026-12-01T00:00:00.000Z",
  stale: false,
  hasCheck: true,
  createdBy: "seed",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedBy: "seed",
  updatedAt: "2026-12-01T00:00:00.000Z",
  ...patch,
});

describe("rulesInForce", () => {
  it("keeps one row per rule: the active one, else the newest retired one", () => {
    const rows = [
      row({ uid: "a", status: "retired", updatedAt: "2026-11-01" }),
      row({ uid: "b" }),
      row({ uid: "c", status: "proposed" }),
      row({ uid: "d", id: "TT-M1", status: "retired", updatedAt: "2026-11-01" }),
      row({ uid: "e", id: "TT-M1", status: "retired", updatedAt: "2026-12-01" }),
      row({ uid: "f", id: "TT-T8", status: "rejected" }),
    ];
    expect(rulesInForce(rows).map((r) => r.uid)).toEqual(["b", "e"]);
  });
});

describe("openProposals", () => {
  it("lists proposals, oldest first", () => {
    const rows = [row({ uid: "x", status: "proposed", createdAt: "2026-12-05" }), row({ uid: "y", status: "proposed", createdAt: "2026-12-02" }), row({})];
    expect(openProposals(rows).map((r) => r.uid)).toEqual(["y", "x"]);
  });
});

describe("proposalChanges", () => {
  it("lists the fields approving would change", () => {
    const changes = proposalChanges(row({}), row({ uid: "p", status: "proposed", params: { maxSeconds: 240 }, level: "warn" }));
    expect(changes).toEqual([
      { field: "level", from: "fail", to: "warn" },
      { field: "maxSeconds", from: "180", to: "240" },
    ]);
  });
  it("says a retire proposal switches the rule off", () => {
    expect(proposalChanges(row({}), row({ status: "proposed", retire: true }))).toEqual([{ field: "status", from: "on", to: "off" }]);
  });
});

describe("ruleEdit", () => {
  it("sends only what changed", () => {
    const r = row({});
    expect(ruleEdit(r, draftOf(r))).toEqual({});
    expect(ruleEdit(r, { ...draftOf(r), params: { maxSeconds: "90" }, on: false, verified: true })).toEqual({
      params: { maxSeconds: 90 },
      status: "retired",
      verified: true,
    });
  });
});
