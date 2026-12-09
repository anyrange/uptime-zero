import { describe, expect, it } from "@effect/vitest";

import { domainExpired, down, jsonBody } from "./fixtures.ts";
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

  it("says when a domain has expired", () => {
    expect(
      jsonBody(
        buildRequest(
          { provider: "google-chat", webhookUrl: "https://chat.googleapis.com/x" },
          domainExpired,
        ),
      ),
    ).toEqual({
      text: "⚠️ *Domain example.com has expired*\nExpiry date: 2026-12-08\nWatched by API",
    });
  });
});
