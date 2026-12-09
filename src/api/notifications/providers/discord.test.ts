import { describe, expect, it } from "@effect/vitest";

import { buildRequest } from "./discord.ts";
import { down, jsonBody } from "./fixtures.ts";

describe("discord", () => {
  it("posts an embed coloured by status", () => {
    const request = buildRequest(
      { provider: "discord", webhookUrl: "https://discord.com/api/webhooks/1/x" },
      down,
    );
    expect(request.url).toBe("https://discord.com/api/webhooks/1/x");
    expect(jsonBody(request)).toEqual({
      embeds: [
        {
          title: "API is down",
          description: "HTTP 503\nhttps://api.example.com",
          color: 0xef_44_44,
          timestamp: "2026-12-08T12:00:00.000Z",
        },
      ],
    });
  });
});
