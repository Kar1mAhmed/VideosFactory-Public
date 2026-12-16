// The Videos table's columns: a choice saved under the old key is kept once, then the old key goes.
import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useColumns } from "./useColumns";

afterEach(() => localStorage.clear());

describe("useColumns", () => {
  it("adopts the columns saved under vf.analytics.columns and removes that key", () => {
    localStorage.setItem("vf.analytics.columns", JSON.stringify(["likes", "views"]));
    const { result } = renderHook(() => useColumns());
    expect(result.current.chosen).toEqual(["likes", "views"]);
    expect(localStorage.getItem("vf.analytics.columns")).toBeNull();
    expect(JSON.parse(localStorage.getItem("vf:analytics:columns") ?? "null")).toEqual(["likes", "views"]);
  });

  it("keeps a choice already under the new key over the old one", () => {
    localStorage.setItem("vf:analytics:columns", JSON.stringify(["shares"]));
    localStorage.setItem("vf.analytics.columns", JSON.stringify(["likes"]));
    const { result } = renderHook(() => useColumns());
    expect(result.current.chosen).toEqual(["shares"]);
    expect(localStorage.getItem("vf.analytics.columns")).toBeNull();
  });
});
