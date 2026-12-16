// Where a component's files go, and its kinds.
import { describe, expect, it } from "vitest";
import { componentDirs } from "./components.service";

describe("componentDirs", () => {
  it("keeps code and media in the component's own folders", () => {
    expect(componentDirs("rumour-stamp")).toEqual({ src: "remotion/src/components/rumour-stamp/", pub: "remotion/public/components/rumour-stamp/" });
  });
});
