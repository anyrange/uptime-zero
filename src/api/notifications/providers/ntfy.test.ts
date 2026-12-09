import { describe, expect, it } from "@effect/vitest";

import { down, expiring, jsonBody, up } from "./fixtures.ts";
import { buildRequest } from "./ntfy.ts";

describe("ntfy", () => {
  it("publishes to ntfy.sh by default, at high priority when down", () => {
    const request = buildRequest({ provider: "ntfy", topic: "ops-alerts" }, down);
    expect(request.url).toBe("https://ntfy.sh/");
    expect(request.headers).not.toHaveProperty("authorization");
    expect(jsonBody(request)).toMatchObject({
      topic: "ops-alerts",
      title: "API is down",
      priority: 4,
      tags: ["rotating_light"],
      click: "https://api.example.com",
    });
  });

  it("publishes to a self-hosted server with its token", () => {
    const request = buildRequest(
      { provider: "ntfy", serverUrl: "https://ntfy.example.com/", topic: "ops", token: "tk_1" },
      up,
    );
    expect(request.url).toBe("https://ntfy.example.com/");
    expect(request.headers).toMatchObject({ authorization: "Bearer tk_1" });
    expect(jsonBody(request)).toMatchObject({ priority: 3, tags: ["white_check_mark"] });
  });

  it("notifies an expiry at normal priority, linking the monitor", () => {
    expect(jsonBody(buildRequest({ provider: "ntfy", topic: "ops" }, expiring))).toMatchObject({
      title: "Certificate for api.example.com:443 expires in 13 days",
      priority: 3,
      tags: ["warning"],
      click: "https://api.example.com",
    });
  });
});
