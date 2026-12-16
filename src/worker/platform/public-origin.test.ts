import { describe, expect, it } from "vitest";
import { AppError } from "./errors";
import { parsePublicOrigin, publicOrigin } from "./public-origin";

describe("parsePublicOrigin", () => {
  it("keeps only the origin of an https address", () => {
    expect(parsePublicOrigin("https://dash.example.com")).toBe("https://dash.example.com");
    expect(parsePublicOrigin(" https://dash.example.com/ ")).toBe("https://dash.example.com");
    expect(parsePublicOrigin("https://dash.example.com:8443/app?x=1")).toBe("https://dash.example.com:8443");
  });

  it("refuses an unset, blank, http or malformed value", () => {
    for (const value of [
      undefined,
      "",
      "   ",
      "http://dash.example.com",
      "dash.example.com",
      "ftp://dash.example.com",
      "https://user:pw@dash.example.com",
      "not a url",
    ])
      expect(parsePublicOrigin(value)).toBeNull();
  });
});

describe("publicOrigin", () => {
  it("gives the configured origin", () => {
    expect(publicOrigin({ PUBLIC_ORIGIN: "https://dash.example.com/" }, "Posting to Instagram")).toBe("https://dash.example.com");
  });

  it("says which variable to set when it is missing or not https, and never falls back to a host", () => {
    for (const env of [{}, { PUBLIC_ORIGIN: "" }, { PUBLIC_ORIGIN: "http://localhost:8787" }]) {
      let error: unknown;
      try {
        publicOrigin(env, "Posting to Instagram");
      } catch (err) {
        error = err;
      }
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).message).toBe(
        'Posting to Instagram needs the dashboard\'s public https address. Set PUBLIC_ORIGIN under "vars" in wrangler.jsonc (or in .dev.vars) to it, for example https://your-dashboard.workers.dev.',
      );
    }
  });
});
