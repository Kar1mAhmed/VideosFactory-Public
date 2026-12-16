// Pure rules of scripts: reading new scripts, the status after an edit, what can be produced,
// and how many scripts a request may ask for.
import { describe, expect, it } from "vitest";
import {
  AUTO_NO_APPROVAL,
  actionReason,
  newScriptRows,
  notProducibleReason,
  requestCount,
  scriptBody,
  statusAfterEdit,
  statusChangeRefusal,
} from "./scripts.rules";

describe("statusChangeRefusal", () => {
  const live = { video_id: "vid_1", video_status: "review" };
  const none = { video_id: null, video_status: null };
  const removed = { video_id: "vid_1", video_status: null };
  it("lets the decided statuses move freely", () => {
    expect(statusChangeRefusal({ status: "approved", ...none }, "review")).toBeNull();
    expect(statusChangeRefusal({ status: "rejected", ...none }, "approved")).toBeNull();
  });
  it("never sets produced by hand", () => {
    expect(statusChangeRefusal({ status: "approved", ...none }, "produced")).toMatch(/cannot be set to produced by hand/);
    expect(statusChangeRefusal({ status: "approved", ...removed }, "produced")).toMatch(/cannot be set to produced by hand/);
  });
  it("keeps a script produced while its video is there, and lets it go once the video is removed", () => {
    expect(statusChangeRefusal({ status: "produced", ...live }, "approved")).toBe(
      "The video `vid_1` was made from this script, so it stays produced. Remove that video first, or write a new script.",
    );
    expect(statusChangeRefusal({ status: "produced", ...removed }, "approved")).toBeNull();
  });
});

describe("actionReason", () => {
  it("asks a Claude session for the person's request, not a person", () => {
    expect(() => actionReason("  ", "claude")).toThrow(/Say in `reason` what the person asked for/);
    expect(actionReason(" Delete the duplicate ", "claude")).toBe("Delete the duplicate");
    expect(actionReason(undefined, "user")).toBe("");
  });
});

const TS = "2026-03-01T10:00:00.000Z";

describe("newScriptRows", () => {
  it("reads scripts for review on a project that waits for approval, each a millisecond apart so the order is kept", () => {
    const rows = newScriptRows(
      [
        { title: " One ", body: "Text\r\none" },
        { title: "Two", script: "Body" },
      ],
      "prj_1",
      null,
      TS,
      true,
    );
    expect(rows.map((r) => [r.title, r.body, r.status, r.at])).toEqual([
      ["One", "Text\none", "review", TS],
      ["Two", "Body", "review", "2026-03-01T10:00:00.001Z"],
    ]);
    expect(rows[0].decidedBy).toBe("");
  });
  it("approves scripts on arrival when the project does not wait for approval (the default)", () => {
    const [row] = newScriptRows([{ title: "T", body: "B" }], "prj_1", null, TS);
    expect(row).toMatchObject({ status: "approved", requestId: null, decidedBy: AUTO_NO_APPROVAL, decidedAt: TS });
    const [fromWrite] = newScriptRows([{ title: "T", body: "B" }], "prj_1", { id: "req_1", kind: "write", created_by_name: "Karim" }, TS, false);
    expect(fromWrite).toMatchObject({ status: "approved", requestId: "req_1", decidedBy: AUTO_NO_APPROVAL });
  });
  it("approves in advance the scripts of a full request, even on a project that waits for approval", () => {
    const [row] = newScriptRows([{ title: "T", body: "B" }], "prj_1", { id: "req_1", kind: "full", created_by_name: "Karim" }, TS, true);
    expect(row).toMatchObject({ status: "approved", requestId: "req_1", decidedBy: "Auto: Karim asked for no review", decidedAt: TS });
  });
  it("keeps a write request's scripts in review on a project that waits for approval", () => {
    const [row] = newScriptRows([{ title: "T", body: "B" }], "prj_1", { id: "req_1", kind: "write", created_by_name: "Karim" }, TS, true);
    expect(row).toMatchObject({ status: "review", decidedBy: "", decidedAt: null });
  });
  it("refuses an empty list, a script without a title and one without text", () => {
    expect(() => newScriptRows([], "prj_1", null, TS)).toThrow("Send at least one script.");
    expect(() => newScriptRows([{ body: "x" }], "prj_1", null, TS)).toThrow("Script 1 has no title.");
    expect(() =>
      newScriptRows(
        [
          { title: "A", body: "x" },
          { title: "B", body: "  " },
        ],
        "prj_1",
        null,
        TS,
      ),
    ).toThrow('Script 2 ("B") has no text.');
  });
  it("caps the text at 20,000 characters", () => {
    expect(scriptBody("x".repeat(25000))).toHaveLength(20000);
  });
});

describe("statusAfterEdit", () => {
  it("sends Claude's text change back to review unless the script is approved", () => {
    expect(statusAfterEdit("changes", "claude", true)).toBe("review");
    expect(statusAfterEdit("approved", "claude", true)).toBe("approved");
    expect(statusAfterEdit("changes", "claude", false)).toBe("changes");
    expect(statusAfterEdit("changes", "user", true)).toBe("changes");
  });
  it("approves Claude's revision when the project does not wait for approval, but not a rejected script", () => {
    expect(statusAfterEdit("changes", "claude", true, false)).toBe("approved");
    expect(statusAfterEdit("review", "claude", true, false)).toBe("approved");
    expect(statusAfterEdit("rejected", "claude", true, false)).toBe("review");
    expect(statusAfterEdit("changes", "user", true, false)).toBe("changes");
  });
});

describe("notProducibleReason", () => {
  it("lets approved and produced scripts through and explains the rest", () => {
    expect(notProducibleReason({ title: "T", status: "approved" })).toBeNull();
    expect(notProducibleReason({ title: "T", status: "produced" })).toBeNull();
    expect(notProducibleReason({ title: "T", status: "review" })).toMatch(/waiting for a person's review/);
    expect(notProducibleReason({ title: "T", status: "changes" })).toMatch(/waiting for changes/);
    expect(notProducibleReason({ title: "T", status: "rejected" })).toMatch(/is rejected/);
  });
});

describe("requestCount", () => {
  it("rounds and accepts 1 to 30", () => {
    expect(requestCount("4.4")).toBe(4);
    expect(requestCount(30)).toBe(30);
  });
  it("refuses anything else", () => {
    for (const v of [0, 31, "x", undefined]) expect(() => requestCount(v)).toThrow("Ask for between 1 and 30 scripts.");
  });
});
