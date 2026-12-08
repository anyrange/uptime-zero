import { describe, expect, it } from "vite-plus/test";

import { transition } from "./transition.ts";

describe("transition", () => {
  it("opens an incident on the first failure", () => {
    expect(transition("up", false)).toEqual({ status: "down", incident: "open" });
    expect(transition("pending", false)).toEqual({ status: "down", incident: "open" });
  });

  it("keeps the open incident while the monitor stays down", () => {
    expect(transition("down", false)).toEqual({ status: "down", incident: "none" });
  });

  it("resolves the incident on the first success", () => {
    expect(transition("down", true)).toEqual({ status: "up", incident: "resolve" });
  });

  it("changes nothing while the monitor stays up", () => {
    expect(transition("up", true)).toEqual({ status: "up", incident: "none" });
    expect(transition("pending", true)).toEqual({ status: "up", incident: "none" });
  });
});
