import { describe, expect, it } from "@effect/vitest";

import { jsonBody, monitor, up } from "./fixtures.ts";
import { buildRequest } from "./webhook.ts";

describe("webhook", () => {
  it("sends stable JSON and its custom headers", () => {
    const request = buildRequest(
      {
        provider: "webhook",
        url: "https://hooks.example.com/in",
        headers: [{ name: "Authorization", value: "Bearer t" }],
      },
      up,
    );
    expect(request.headers).toMatchObject({ authorization: "Bearer t" });
    expect(jsonBody(request)).toEqual({
      event: "monitor.up",
      monitor,
      status: "up",
      cause: null,
      at: "2026-12-08T12:00:00.000Z",
    });
  });
});
