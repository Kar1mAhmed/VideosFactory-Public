// One app icon everywhere: TikTok's review refuses an app whose icon differs from the website's or the
// browser tab's.
import { readFileSync } from "node:fs";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppIcon } from "./AppIcon";

const text = (path: string) => readFileSync(path, "utf8").replace(/\r\n/g, "\n");

describe("AppIcon", () => {
  it("shows the browser tab's icon, which is the app icon sent to the platforms", () => {
    const { container } = render(<AppIcon />);
    const src = container.querySelector("img")?.getAttribute("src");
    expect(text("index.html")).toContain(`href="${src}"`);
    expect(text("public/favicon.svg")).toBe(text("brand/app-icon.svg"));
  });

  it("is the icon of the policy pages, in the tab and beside the name", () => {
    const { container } = render(<AppIcon />);
    const src = container.querySelector("img")?.getAttribute("src");
    for (const page of ["public/privacy.html", "public/terms.html"]) {
      expect(text(page)).toContain(`href="${src}"`);
      expect(text(page)).toContain(`src="${src}"`);
    }
  });
});
