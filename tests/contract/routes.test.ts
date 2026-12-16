// Pins the route table: every method and path, and which of the auth middleware (sameOrigin,
// requireUser, requireAdmin) runs before each one. Sorted, so moving a route between files
// changes nothing; a change here means an /api URL was added, removed or re-gated.
import { describe, expect, it } from "vitest";
import { endpoints, middlewarePerRoute } from "../helpers/routes";

describe("route table", () => {
  it("has the same endpoints", async () => {
    const lines = endpoints().map((r) => `${r.method.padEnd(6)} ${r.path}`);
    await expect(lines.join("\n") + "\n").toMatchFileSnapshot("__snapshots__/routes.txt");
  });

  it("applies the same middleware to each endpoint", async () => {
    const lines = middlewarePerRoute().map((r) => `${r.method.padEnd(6)} ${r.path}${r.middleware.length ? `  [${r.middleware.join(", ")}]` : ""}`);
    await expect(lines.join("\n") + "\n").toMatchFileSnapshot("__snapshots__/routes-middleware.txt");
  });
});
