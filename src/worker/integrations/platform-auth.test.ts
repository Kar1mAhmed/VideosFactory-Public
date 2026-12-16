import { describe, expect, it } from "vitest";
import { facebookStoredScopes } from "./platform-auth";

describe("facebookStoredScopes", () => {
  it("keeps only the permissions the person granted", () => {
    const granted = new Set(["pages_show_list", "pages_read_engagement", "pages_manage_posts", "instagram_basic", "instagram_content_publish"]);
    expect(facebookStoredScopes(granted)).toEqual({
      page: "pages_show_list,pages_read_engagement,pages_manage_posts",
      instagram: "via_facebook,instagram_basic,instagram_content_publish",
    });
  });

  it("stores the insights permissions when granted", () => {
    const granted = new Set([
      "pages_show_list",
      "pages_read_engagement",
      "pages_manage_posts",
      "read_insights",
      "instagram_basic",
      "instagram_content_publish",
      "instagram_manage_insights",
    ]);
    expect(facebookStoredScopes(granted)).toEqual({
      page: "pages_show_list,pages_read_engagement,pages_manage_posts,read_insights",
      instagram: "via_facebook,instagram_basic,instagram_content_publish,instagram_manage_insights",
    });
  });

  it("falls back to the publishing permissions when the grant is unknown", () => {
    expect(facebookStoredScopes(null)).toEqual({
      page: "pages_show_list,pages_read_engagement,pages_manage_posts",
      instagram: "via_facebook,instagram_basic,instagram_content_publish",
    });
  });
});
