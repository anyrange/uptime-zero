import { describe, expect, it } from "@effect/vitest";

import { down, jsonBody } from "./fixtures.ts";
import { buildRequest } from "./google-chat.ts";

describe("google-chat", () => {
  it("posts a text message", () => {
    const request = buildRequest(
      { provider: "google-chat", webhookUrl: "https://chat.googleapis.com/v1/spaces/S/messages" },
      down,
    );
    expect(jsonBody(request)).toEqual({
      text: "🔴 *API is down*\nHTTP 503\nhttps://api.example.com",
    });
  });
});
