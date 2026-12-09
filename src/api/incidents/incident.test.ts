import { describe, expect, it } from "vite-plus/test";

import { suggestedState } from "#/contracts/incidents.ts";

import { afterUpdate } from "./incident.ts";

describe("afterUpdate", () => {
  it("takes the update's state and stays open until resolved", () => {
    expect(afterUpdate({ resolvedAt: null }, { state: "identified" }, 10)).toEqual({
      state: "identified",
      resolvedAt: null,
    });
  });

  it("resolves on a resolved update, keeping the first resolution", () => {
    expect(afterUpdate({ resolvedAt: null }, { state: "resolved" }, 10)).toEqual({
      state: "resolved",
      resolvedAt: 10,
    });
    expect(afterUpdate({ resolvedAt: 10 }, { state: "resolved" }, 20)).toEqual({
      state: "resolved",
      resolvedAt: 10,
    });
  });

  it("reopens a resolved incident on any other update", () => {
    expect(afterUpdate({ resolvedAt: 10 }, { state: "monitoring" }, 20)).toEqual({
      state: "monitoring",
      resolvedAt: null,
    });
  });
});

describe("suggestedState", () => {
  it("moves to the next state in order", () => {
    expect(suggestedState("investigating")).toBe("identified");
    expect(suggestedState("identified")).toBe("monitoring");
    expect(suggestedState("monitoring")).toBe("resolved");
  });

  it("stays resolved", () => {
    expect(suggestedState("resolved")).toBe("resolved");
  });
});
