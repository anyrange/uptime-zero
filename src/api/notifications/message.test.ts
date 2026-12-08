import { describe, expect, it } from "@effect/vitest";

import { buildRequest } from "./message.ts";
import type { AlertEvent } from "./message.ts";

const monitor = { id: "m1", name: "API", url: "https://api.example.com" };
const down: AlertEvent = {
  kind: "status",
  monitor,
  status: "down",
  at: Date.UTC(2026, 11, 8, 12),
  cause: "HTTP 503",
};

describe("buildRequest", () => {
  it("posts a Telegram message to the bot's chat, with the cause", () => {
    const request = buildRequest({ provider: "telegram", botToken: "123:abc", chatId: "42" }, down);
    expect(request.url).toBe("https://api.telegram.org/bot123:abc/sendMessage");
    expect(request.body).toMatchObject({
      chat_id: "42",
      text: "🔴 API is down\nHTTP 503\nhttps://api.example.com",
    });
  });

  it("sends a webhook stable JSON and its custom headers", () => {
    const request = buildRequest(
      {
        provider: "webhook",
        url: "https://hooks.example.com/in",
        headers: [{ name: "Authorization", value: "Bearer t" }],
      },
      { ...down, status: "up", cause: null },
    );
    expect(request.headers).toEqual({ Authorization: "Bearer t" });
    expect(request.body).toEqual({
      event: "monitor.up",
      monitor,
      status: "up",
      cause: null,
      at: "2026-12-08T12:00:00.000Z",
    });
  });
});
