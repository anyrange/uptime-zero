import { describe, expect, it } from "vite-plus/test";

import { transition } from "./transition.ts";

describe("transition", () => {
  it("opens an incident on the first failure", () => {
    expect(transition("up", "down")).toEqual({ status: "down", incident: "open" });
    expect(transition("pending", "down")).toEqual({ status: "down", incident: "open" });
    expect(transition("degraded", "down")).toEqual({ status: "down", incident: "open" });
  });

  it("keeps the open incident while the monitor stays down", () => {
    expect(transition("down", "down")).toEqual({ status: "down", incident: "none" });
  });

  it("resolves the incident on the first passing check, slow or not", () => {
    expect(transition("down", "up")).toEqual({ status: "up", incident: "resolve" });
    expect(transition("down", "degraded")).toEqual({ status: "degraded", incident: "resolve" });
  });

  it("never opens an incident for a degraded check", () => {
    expect(transition("up", "degraded")).toEqual({ status: "degraded", incident: "none" });
    expect(transition("pending", "degraded")).toEqual({ status: "degraded", incident: "none" });
    expect(transition("degraded", "up")).toEqual({ status: "up", incident: "none" });
  });
});
