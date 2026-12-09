import { describe, expect, it } from "vite-plus/test";

import { transition } from "./transition.ts";

describe("transition", () => {
  it("opens an outage on the first failure", () => {
    expect(transition("up", "down")).toEqual({ status: "down", outage: "open" });
    expect(transition("pending", "down")).toEqual({ status: "down", outage: "open" });
    expect(transition("degraded", "down")).toEqual({ status: "down", outage: "open" });
  });

  it("keeps the open outage while the monitor stays down", () => {
    expect(transition("down", "down")).toEqual({ status: "down", outage: "none" });
  });

  it("resolves the outage on the first passing check, slow or not", () => {
    expect(transition("down", "up")).toEqual({ status: "up", outage: "resolve" });
    expect(transition("down", "degraded")).toEqual({ status: "degraded", outage: "resolve" });
  });

  it("never opens an outage for a degraded check", () => {
    expect(transition("up", "degraded")).toEqual({ status: "degraded", outage: "none" });
    expect(transition("pending", "degraded")).toEqual({ status: "degraded", outage: "none" });
    expect(transition("degraded", "up")).toEqual({ status: "up", outage: "none" });
  });
});

describe("transition during maintenance", () => {
  it("opens no outage for a failure and shows maintenance", () => {
    expect(transition("up", "down", true)).toEqual({ status: "maintenance", outage: "none" });
    expect(transition("maintenance", "down", true)).toEqual({
      status: "maintenance",
      outage: "none",
    });
  });

  it("shows maintenance for a passing check too", () => {
    expect(transition("up", "up", true)).toEqual({ status: "maintenance", outage: "none" });
  });

  it("keeps an outage from before the window open until a check passes", () => {
    expect(transition("down", "down", true)).toEqual({ status: "down", outage: "none" });
    expect(transition("down", "up", true)).toEqual({ status: "maintenance", outage: "resolve" });
  });

  it("opens an outage for the first failure after the window", () => {
    expect(transition("maintenance", "down")).toEqual({ status: "down", outage: "open" });
    expect(transition("maintenance", "up")).toEqual({ status: "up", outage: "none" });
  });
});
