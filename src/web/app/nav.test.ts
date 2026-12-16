import { describe, expect, it } from "vitest";
import { isCreatorPage, menuGroupsFor, navFor, phoneTabsFor } from "./nav";

const paths = (links: { to: string }[]) => links.map((l) => l.to);

describe("a creator's navigation", () => {
  it("shows only their pages in the sidebar, the phone bar and the phone menu", () => {
    expect(navFor(true).flatMap((g) => paths(g.links))).toEqual(["/start", "/projects", "/videos", "/styles", "/sounds", "/claude"]);
    expect(paths(phoneTabsFor(true))).toEqual(["/start", "/projects", "/videos"]);
    expect(menuGroupsFor(true).flatMap((g) => paths(g.links))).toEqual(["/styles", "/sounds", "/claude"]);
  });

  it("keeps the team's navigation for everyone else", () => {
    expect(paths(phoneTabsFor(false))).toContain("/tasks");
    expect(menuGroupsFor(false).flatMap((g) => paths(g.links))).toContain("/team");
  });

  it("hides the Claude page while Claude is off for the creator", () => {
    expect(navFor(true, false).flatMap((g) => paths(g.links))).not.toContain("/claude");
    expect(menuGroupsFor(true, false).flatMap((g) => paths(g.links))).not.toContain("/claude");
    expect(isCreatorPage("/claude", false)).toBe(false);
    expect(isCreatorPage("/styles", false)).toBe(true);
  });

  it("lets a creator open only their pages", () => {
    expect(isCreatorPage("/projects/cara-channel/videos")).toBe(true);
    expect(isCreatorPage("/claude")).toBe(true);
    expect(isCreatorPage("/start")).toBe(true);
    expect(isCreatorPage("/team")).toBe(false);
    expect(isCreatorPage("/tasks")).toBe(false);
    expect(isCreatorPage("/videosx")).toBe(false);
  });
});
