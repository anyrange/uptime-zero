import { describe, expect, it } from "@effect/vitest";

import { down, jsonBody } from "./fixtures.ts";
import { buildRequest } from "./pushover.ts";

describe("pushover", () => {
  it("sends a high-priority message that links the monitor", () => {
    const request = buildRequest({ provider: "pushover", appToken: "a", userKey: "u" }, down);
    expect(request.url).toBe("https://api.pushover.net/1/messages.json");
    expect(jsonBody(request)).toMatchObject({
      token: "a",
      user: "u",
      title: "API is down",
      priority: 1,
      url: "https://api.example.com",
    });
  });
});
