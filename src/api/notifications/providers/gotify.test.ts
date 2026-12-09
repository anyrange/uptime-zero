import { describe, expect, it } from "@effect/vitest";

import { down, expiring, jsonBody } from "./fixtures.ts";
import { buildRequest } from "./gotify.ts";

describe("gotify", () => {
  it("sends the app token as a header, not in the URL", () => {
    const request = buildRequest(
      { provider: "gotify", serverUrl: "https://push.example.com/gotify/", appToken: "A1" },
      down,
    );
    expect(request.url).toBe("https://push.example.com/gotify/message");
    expect(request.headers).toMatchObject({ "x-gotify-key": "A1" });
    expect(jsonBody(request)).toMatchObject({ title: "API is down", priority: 8 });
  });

  it("notifies an expiry at normal priority", () => {
    expect(
      jsonBody(
        buildRequest(
          { provider: "gotify", serverUrl: "https://gotify.example.com", appToken: "t" },
          expiring,
        ),
      ),
    ).toMatchObject({ priority: 5 });
  });
});
