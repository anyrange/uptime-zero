import { describe, expect, it } from "@effect/vitest";

import { down, expiring, jsonBody, monitor } from "./fixtures.ts";
import { buildRequest } from "./telegram.ts";

describe("telegram", () => {
  it("posts a message to the bot's chat, with the cause", () => {
    const request = buildRequest({ provider: "telegram", botToken: "123:abc", chatId: "42" }, down);
    expect(request.url).toBe("https://api.telegram.org/bot123:abc/sendMessage");
    expect(jsonBody(request)).toMatchObject({
      chat_id: "42",
      text: "🔴 API is down\nHTTP 503\nhttps://api.example.com",
    });
  });

  it("leaves the URL out for a heartbeat, which has none", () => {
    const request = buildRequest(
      { provider: "telegram", botToken: "123:abc", chatId: "42" },
      { ...down, monitor: { ...monitor, url: null }, cause: "No ping within 65 min" },
    );
    expect(jsonBody(request)).toMatchObject({ text: "🔴 API is down\nNo ping within 65 min" });
  });

  it("says what expires and when", () => {
    expect(
      jsonBody(buildRequest({ provider: "telegram", botToken: "1:a", chatId: "42" }, expiring)),
    ).toMatchObject({
      text: "⚠️ Certificate for api.example.com:443 expires in 13 days\nExpiry date: 2026-12-22\nWatched by API",
    });
  });
});
